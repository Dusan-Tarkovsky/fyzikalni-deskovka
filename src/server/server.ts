// HTTP (API, static client, health) + WebSocket (/ws) server.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { API, CLOSE, MAX_MESSAGE_BYTES, WS_PATH, type ConfigResponse, type CreateRoomResponse, type LecturerInfo, type RoomListItem, type ServerMessage } from "../shared/protocol";
import { isRecord, text } from "../shared/validate";
import { GAME_VERSION } from "../shared/version";
import { Sessions, hashPassword, sessionCookie, verifyPassword } from "./auth";
import { Hub } from "./hub";
import { log } from "./log";
import { parseClientMessage, parseSettings } from "./messages";
import type { Conn, Room, RoomData } from "./room";
import { Store, type LecturerRow } from "./store";

export interface ServerOptions {
  port: number;
  host?: string;
  dataDir: string;
  staticDir: string;
  sessionSecret?: string;
  /** Lecturer registration requires this code (unset = open registration). */
  signupCode?: string;
  secureCookies?: boolean;
  trustProxy?: boolean;
  /** Game clock (station timers); tests advance it instead of waiting. */
  now?: () => number;
}

export interface RunningServer {
  port: number;
  hub: Hub;
  store: Store;
  close(): Promise<void>;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".glb": "model/gltf-binary",
};

/** Simple fixed-window limiter per key. */
class Limiter {
  private hits = new Map<string, { n: number; until: number }>();
  constructor(
    private max: number,
    private windowMs: number,
  ) {}
  allow(key: string, now = Date.now()): boolean {
    const h = this.hits.get(key);
    if (!h || h.until < now) {
      if (this.hits.size > 10_000) this.hits.clear();
      this.hits.set(key, { n: 1, until: now + this.windowMs });
      return true;
    }
    return ++h.n <= this.max;
  }
}

export async function startServer(o: ServerOptions): Promise<RunningServer> {
  const store = new Store(o.dataDir === ":memory:" ? ":memory:" : join(o.dataDir, "trosecnici.db"));
  const sessions = new Sessions(store, o.sessionSecret);
  const hub = new Hub(store, o.now);
  const authLimiter = new Limiter(10, 60_000);
  const createLimiter = new Limiter(20, 60_000);
  const staticRoot = resolve(o.staticDir);

  const ip = (req: IncomingMessage) =>
    (o.trustProxy ? String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() : "") || req.socket.remoteAddress || "?";

  function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers });
    res.end(JSON.stringify(body));
  }

  async function body(req: IncomingMessage): Promise<unknown> {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > 16 * 1024) throw new Error("too large");
      chunks.push(c as Buffer);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    } catch {
      return null;
    }
  }

  const info = (l: LecturerRow): LecturerInfo => ({ id: l.id, email: l.email, name: l.name });

  async function api(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const now = Date.now();
    const method = req.method ?? "GET";
    const me = sessions.lecturer(req.headers.cookie, now);

    if (path === API.config && method === "GET") {
      const c: ConfigResponse = { version: GAME_VERSION, signupCodeRequired: !!o.signupCode };
      return json(res, 200, c);
    }
    if (path === API.me && method === "GET") return me ? json(res, 200, info(me)) : json(res, 401, { error: "Nepřihlášen" });

    if ((path === API.login || path === API.register) && method === "POST") {
      if (!authLimiter.allow(ip(req), now)) return json(res, 429, { error: "Příliš mnoho pokusů, zkuste to za minutu." });
      const b = await body(req);
      if (!isRecord(b)) return json(res, 400, { error: "Neplatný požadavek" });
      const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
      const password = typeof b.password === "string" ? b.password : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return json(res, 400, { error: "Zadejte platný e-mail." });
      if (password.length < 8 || password.length > 200) return json(res, 400, { error: "Heslo musí mít aspoň 8 znaků." });
      let lect: LecturerRow | null;
      if (path === API.register) {
        const name = text(b.name, 60);
        if (!name) return json(res, 400, { error: "Zadejte jméno." });
        if (o.signupCode && b.signupCode !== o.signupCode) return json(res, 403, { error: "Neplatný registrační kód." });
        const id = store.createLecturer(email, name, await hashPassword(password), now);
        if (id === null) return json(res, 409, { error: "Účet s tímto e-mailem už existuje." });
        lect = store.lecturerById(id);
        log(`nový lektor ${email}`);
      } else {
        lect = store.lecturerByEmail(email);
        if (!lect || !(await verifyPassword(password, lect.pass_hash))) return json(res, 401, { error: "Nesprávný e-mail nebo heslo." });
      }
      const cookie = sessions.create(lect!.id, now);
      return json(res, 200, info(lect!), { "set-cookie": sessionCookie(cookie, !!o.secureCookies) });
    }
    if (path === API.logout && method === "POST") {
      sessions.destroy(req.headers.cookie);
      return json(res, 200, { ok: true }, { "set-cookie": sessionCookie("", !!o.secureCookies, 0) });
    }

    if (path === API.rooms && method === "POST") {
      if (!createLimiter.allow(ip(req), now)) return json(res, 429, { error: "Příliš mnoho nových místností, zkuste to za chvíli." });
      const b = await body(req);
      const settings = parseSettings(isRecord(b) && b.settings !== undefined ? b.settings : {});
      if (!settings) return json(res, 400, { error: "Neplatné nastavení." });
      const { room, hostToken } = hub.create(me?.id ?? null, settings);
      const r: CreateRoomResponse = { code: room.code, hostToken };
      return json(res, 200, r);
    }
    if (path === API.rooms && method === "GET") {
      if (!me) return json(res, 401, { error: "Nepřihlášen" });
      const list: RoomListItem[] = store.roomsOf(me.id).map((row) => {
        const live = hub.get(row.code);
        const d: RoomData = live ? live.data : (JSON.parse(row.data) as RoomData);
        return {
          code: row.code,
          title: d.settings.title,
          phase: d.phase,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          players: d.players.length,
          groups: d.groups.length,
          escaped: d.groups.filter((g) => g.escapedAt !== null).length,
        };
      });
      return json(res, 200, list);
    }
    const m = /^\/api\/rooms\/([A-Z0-9]{4,8})(\/results\.csv)?$/.exec(path);
    if (m) {
      const room = hub.get(m[1]);
      if (!room) return json(res, 404, { error: "Místnost neexistuje." });
      const host = String(req.headers["x-host-token"] ?? new URL(req.url ?? "/", "http://x").searchParams.get("host") ?? "");
      if (!room.isHost(host || undefined, me?.id ?? null)) return json(res, 403, { error: "Nemáte přístup." });
      if (m[2] && method === "GET") {
        const csv = room
          .results()
          .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";"))
          .join("\r\n");
        res.writeHead(200, {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="vysledky-${room.code}.csv"`,
          "cache-control": "no-store",
        });
        return void res.end("\ufeff" + csv);
      }
      if (!m[2] && method === "DELETE") {
        hub.archive(room.code);
        return json(res, 200, { ok: true });
      }
    }
    return json(res, 404, { error: "Nenalezeno" });
  }

  function serveStatic(req: IncomingMessage, res: ServerResponse, path: string): void {
    let file = normalize(join(staticRoot, decodeURIComponent(path)));
    if (!file.startsWith(staticRoot)) {
      res.writeHead(400).end();
      return;
    }
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(staticRoot, "index.html");
    if (!existsSync(file)) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Klient není sestavený (npm run build).");
      return;
    }
    const ext = extname(file);
    const immutable = path.startsWith("/assets/");
    res.writeHead(200, {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "cache-control": immutable ? "public, max-age=31536000, immutable" : ext === ".html" ? "no-cache" : "public, max-age=3600",
      "x-content-type-options": "nosniff",
    });
    if (req.method === "HEAD") return void res.end();
    createReadStream(file).pipe(res);
  }

  const server = createServer((req, res) => {
    const path = (req.url ?? "/").split("?")[0];
    if (path === "/healthz") return json(res, 200, { ok: true, version: GAME_VERSION, rooms: hub.size });
    if (path.startsWith("/api/"))
      return void api(req, res, path).catch((e) => {
        log(`API chyba ${path}: ${e}`);
        if (!res.headersSent) json(res, 500, { error: "Chyba serveru" });
      });
    if (req.method !== "GET" && req.method !== "HEAD") return void res.writeHead(405).end();
    serveStatic(req, res, path);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  server.on("upgrade", (req, socket, head) => {
    if ((req.url ?? "").split("?")[0] !== WS_PATH) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => onSocket(ws, req));
  });

  function onSocket(ws: WebSocket & { alive?: boolean }, req: IncomingMessage): void {
    ws.alive = true;
    ws.on("pong", () => (ws.alive = true));
    let room: Room | null = null;
    const conn: Conn = {
      send(msg: ServerMessage) {
        if (ws.readyState !== ws.OPEN) return;
        if (ws.bufferedAmount > 4 * 1024 * 1024) return void ws.terminate();
        ws.send(JSON.stringify(msg));
      },
      close(code, reason) {
        ws.close(code, reason);
      },
    };
    const helloTimer = setTimeout(() => !room && ws.close(CLOSE.helloTimeout, "hello"), 15_000);
    // ~30 messages/s sustained with bursts (slider drags send ≤ 12/s).
    let tokens = 60;
    let last = Date.now();
    ws.on("message", (data, isBinary) => {
      const now = Date.now();
      tokens = Math.min(60, tokens + ((now - last) / 1000) * 30);
      last = now;
      if (--tokens < 0) return conn.send({ type: "error", code: "rate_limited", message: "Příliš mnoho zpráv." });
      if (isBinary) return;
      const msg = parseClientMessage(data.toString());
      if (!msg) return conn.send({ type: "error", code: "bad_message", message: "Neplatná zpráva." });
      if (msg.type === "ping") return conn.send({ type: "pong", serverNow: now });
      if (msg.type === "hello") {
        if (room) return;
        const r = hub.get(msg.code);
        if (!r) {
          conn.send({ type: "error", code: "no_room", message: "Místnost s tímto kódem neexistuje." });
          return conn.close(CLOSE.noRoom, "no room");
        }
        if (msg.role === "teacher") {
          const lect = sessions.lecturer(req.headers.cookie, now);
          if (!r.isHost(msg.hostToken, lect?.id ?? null)) {
            conn.send({ type: "error", code: "not_allowed", message: "K této místnosti nemáte učitelský přístup." });
            return conn.close(CLOSE.denied, "denied");
          }
          room = r;
          clearTimeout(helloTimer);
          return r.attachTeacher(conn);
        }
        const err = r.attachStudent(conn, msg.token, msg.name);
        if (err) {
          const text = {
            kicked: "Učitel tě z této místnosti odebral.",
            room_full: "Místnost je plná.",
            name_taken: "Toto jméno už v místnosti někdo používá. Zvol jiné.",
          }[err as "kicked" | "room_full" | "name_taken"];
          conn.send({ type: "error", code: err, message: text ?? "Nelze se připojit." });
          return conn.close(CLOSE.denied, err);
        }
        room = r;
        clearTimeout(helloTimer);
        return;
      }
      if (!room) return conn.send({ type: "error", code: "not_allowed", message: "Nejdřív se připoj do místnosti." });
      room.handle(conn, msg);
    });
    ws.on("close", () => {
      clearTimeout(helloTimer);
      room?.detach(conn);
    });
    ws.on("error", () => ws.terminate());
  }

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients as Set<WebSocket & { alive?: boolean }>) {
      if (ws.alive === false) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, 30_000);
  heartbeat.unref();

  const pruneTimer = setInterval(() => store.pruneSessions(Date.now()), 3600_000);
  pruneTimer.unref();

  const { promise, resolve: done } = Promise.withResolvers<void>();
  server.listen(o.port, o.host, () => done());
  await promise;
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : o.port;

  return {
    port,
    hub,
    store,
    async close() {
      clearInterval(heartbeat);
      clearInterval(pruneTimer);
      hub.close();
      for (const ws of wss.clients) ws.close(1012, "Restart serveru");
      const closed = Promise.withResolvers<void>();
      server.close(() => closed.resolve());
      server.closeAllConnections();
      await closed.promise;
      store.close();
    },
  };
}
