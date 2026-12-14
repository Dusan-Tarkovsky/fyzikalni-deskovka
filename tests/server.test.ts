// End-to-end: real HTTP + WebSocket server with an in-memory database.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { ClientMessage, CreateRoomResponse, ServerMessage } from "../src/shared/protocol";
import { startServer, type RunningServer } from "../src/server/server";

let srv: RunningServer;
let base: string;
/** Added to the game clock (station timers) instead of sleeping. */
let skew = 0;

beforeAll(async () => {
  srv = await startServer({ port: 0, host: "127.0.0.1", dataDir: ":memory:", staticDir: "tests/__no_client__", now: () => Date.now() + skew });
  base = `http://127.0.0.1:${srv.port}`;
});
afterAll(async () => {
  await srv.close();
});

class Client {
  ws: WebSocket;
  msgs: ServerMessage[] = [];
  private waiters: { pred: (m: ServerMessage) => boolean; res: (m: ServerMessage) => void }[] = [];
  closed: number | null = null;
  constructor(hello: ClientMessage, headers: Record<string, string> = {}) {
    this.ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { headers });
    this.ws.on("open", () => this.ws.send(JSON.stringify(hello)));
    this.ws.on("message", (d) => {
      const m = JSON.parse(d.toString()) as ServerMessage;
      this.msgs.push(m);
      this.waiters = this.waiters.filter((w) => (w.pred(m) ? (w.res(m), false) : true));
    });
    this.ws.on("close", (code) => (this.closed = code));
  }
  send(m: ClientMessage): void {
    this.ws.send(JSON.stringify(m));
  }
  next<T extends ServerMessage["type"]>(type: T, pred: (m: Extract<ServerMessage, { type: T }>) => boolean = () => true, ms = 3000): Promise<Extract<ServerMessage, { type: T }>> {
    const found = this.msgs.find((m) => m.type === type && pred(m as Extract<ServerMessage, { type: T }>));
    if (found) {
      this.msgs.splice(this.msgs.indexOf(found), 1);
      return Promise.resolve(found as Extract<ServerMessage, { type: T }>);
    }
    const { promise, resolve, reject } = Promise.withResolvers<Extract<ServerMessage, { type: T }>>();
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${type}`)), ms);
    this.waiters.push({
      pred: (m) => m.type === type && pred(m as Extract<ServerMessage, { type: T }>),
      res: (m) => {
        clearTimeout(t);
        this.msgs.splice(this.msgs.indexOf(m), 1);
        resolve(m as Extract<ServerMessage, { type: T }>);
      },
    });
    return promise;
  }
  close(): void {
    this.ws.close();
  }
}

async function createRoom(settings: object = {}): Promise<CreateRoomResponse> {
  const r = await fetch(`${base}/api/rooms`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ settings }) });
  expect(r.status).toBe(200);
  return (await r.json()) as CreateRoomResponse;
}

const token = (n: number) => `student-token-${n}`.padEnd(24, "x");

describe("rooms", () => {
  it("teacher needs the host token", async () => {
    const { code } = await createRoom();
    const bad = new Client({ type: "hello", role: "teacher", code, hostToken: "x".repeat(32) });
    await bad.next("error", (m) => m.code === "not_allowed");
    const none = new Client({ type: "hello", role: "teacher", code: "ZZZZZ", hostToken: "x".repeat(32) });
    await none.next("error", (m) => m.code === "no_room");
  });

  it("group play: synced params, server-evaluated attempts, rejection of forged input", async () => {
    const { code, hostToken } = await createRoom({ groupCount: 2, maxGroupSize: 2 });
    const teacher = new Client({ type: "hello", role: "teacher", code, hostToken });
    await teacher.next("welcome");
    const a = new Client({ type: "hello", role: "student", code, token: token(1), name: "Anička" });
    const b = new Client({ type: "hello", role: "student", code, token: token(2), name: "Bětka" });
    const c = new Client({ type: "hello", role: "student", code, token: token(3), name: "Cyril" });
    const aw = await a.next("welcome");
    await b.next("welcome");
    await c.next("welcome");
    // Duplicate name is refused.
    const dup = new Client({ type: "hello", role: "student", code, token: token(4), name: "anička" });
    await dup.next("error", (m) => m.code === "name_taken");

    a.send({ type: "join", groupId: 0 });
    await a.next("group", (m) => m.groupId === 0);
    b.send({ type: "join", groupId: 0 });
    await b.next("group", (m) => m.groupId === 0);
    c.send({ type: "join", groupId: 0 });
    await c.next("error", (m) => m.code === "group_full");
    c.send({ type: "join", groupId: 1 });
    await c.next("group", (m) => m.groupId === 1);

    // Before the start nothing can be attempted.
    a.send({ type: "attempt", stationId: "paka" });
    expect((await a.next("notice")).notice.text).toMatch(/nezačala/);

    teacher.send({ type: "start" });
    await a.next("room", (m) => m.room.phase === "running");

    // Forged parameters (off the slider grid / out of range) are rejected and the client is resynced.
    a.send({ type: "params", stationId: "paka", params: { xB: -0.83, L: 3 } });
    expect((await a.next("notice")).notice.text).toMatch(/Neplatné/);
    await a.next("station", (m) => m.cause === "sync");
    a.send({ type: "params", stationId: "paka", params: { xB: -0.8, L: 99 } });
    expect((await a.next("notice")).notice.text).toMatch(/Neplatné/);

    // A valid change reaches the other member (and not the other group).
    a.send({ type: "params", stationId: "paka", params: { xB: -0.8, L: 3 } });
    const synced = await b.next("station", (m) => m.cause === "params");
    expect(synced.state.params).toEqual({ xB: -0.8, L: 3 });
    expect(synced.by).toBe(aw.playerId);
    expect(c.msgs.some((m) => m.type === "station" && m.cause === "params")).toBe(false);

    // Cyril (group 2) cannot touch group 1's station; his own station has default params.
    c.send({ type: "attempt", stationId: "paka" });
    const own = await c.next("station", (m) => m.cause === "attempt");
    expect(own.groupId).toBe(1);
    expect(own.state.last?.outcome.result).toBe("sila"); // defaults xB −1.5, L 3 for group 2's variant

    // B fires the attempt; the server evaluates the stored params.
    b.send({ type: "attempt", stationId: "paka" });
    const res = await a.next("station", (m) => m.cause === "attempt");
    expect(res.state.last?.outcome).toMatchObject({ result: "ok", ok: true });
    expect(res.state.last?.by).toBe("Bětka");
    expect(res.state.solved).toBe(true);
    // While the animation runs, edits are refused.
    a.send({ type: "params", stationId: "paka", params: { xB: -1, L: 3 } });
    expect((await a.next("notice")).notice.text).toMatch(/doběhne/);

    // Raft is locked until the other four stations are solved.
    a.send({ type: "attempt", stationId: "vor" });
    expect((await a.next("notice")).notice.text).toMatch(/Vor můžete stavět/);

    // Teacher sees the progress.
    const view = await teacher.next("room", (m) => !!m.room.groups[0].stations.paka?.solved);
    expect(view.room.groups[0].stations.paka?.attempts).toBe(1);

    // Reconnect with the same token resumes the same player and its group state.
    a.close();
    const a2 = new Client({ type: "hello", role: "student", code, token: token(1), name: "Anička" });
    const w2 = await a2.next("welcome");
    expect(w2.playerId).toBe(aw.playerId);
    const g = await a2.next("group");
    expect(g.stations.paka?.solved).toBe(true);

    // Pause blocks attempts.
    teacher.send({ type: "pause" });
    await a2.next("room", (m) => m.room.phase === "paused");
    a2.send({ type: "attempt", stationId: "hydraulika" });
    expect((await a2.next("notice")).notice.text).toMatch(/pozastavená/);

    // Kick closes the socket and bans the token.
    teacher.send({ type: "kick", playerId: w2.playerId! });
    await a2.next("error", (m) => m.code === "kicked");
    const again = new Client({ type: "hello", role: "student", code, token: token(1), name: "Anička" });
    await again.next("error", (m) => m.code === "kicked");

    for (const x of [teacher, b, c, dup, again]) x.close();
  });

  it("solving all five stations lets the group escape", async () => {
    const { code, hostToken } = await createRoom({ groupCount: 1, order: "sequential" });
    const teacher = new Client({ type: "hello", role: "teacher", code, hostToken });
    await teacher.next("welcome");
    teacher.send({ type: "start" });
    const a = new Client({ type: "hello", role: "student", code, token: token(7), name: "Eva" });
    await a.next("welcome");
    a.send({ type: "join", groupId: 0 });
    await a.next("group");
    // Sequential order: station 2 is locked until 1 is solved.
    a.send({ type: "attempt", stationId: "hydraulika" });
    expect((await a.next("notice")).notice.text).toMatch(/předchozí/);
    const solutions = [
      ["paka", { xB: -0.8, L: 3 }],
      ["hydraulika", { S1: 10, S2: 250 }],
      ["barely", { L: 5 }],
      ["kladky", { pevne: 2, volne: 2 }],
      ["vor", { pieces: ["sud", "sud", "sud"], built: true }],
    ] as const;
    for (const [stationId, params] of solutions) {
      a.send({ type: "params", stationId, params });
      await a.next("station", (m) => m.stationId === stationId && m.cause === "params");
      a.send({ type: "attempt", stationId });
      const r = await a.next("station", (m) => m.stationId === stationId && m.cause === "attempt");
      expect(r.state.last?.outcome.ok, stationId).toBe(true);
    }
    const v = await teacher.next("room", (m) => m.room.groups[0].escapedAt !== null);
    expect(Object.values(v.room.groups[0].stations).every((s) => s?.solved)).toBe(true);
    teacher.close();
    a.close();
  });

  it("time limit refuses attempts once the station's clock ran out", async () => {
    const { code, hostToken } = await createRoom({ timeLimitSec: 1 });
    const teacher = new Client({ type: "hello", role: "teacher", code, hostToken });
    await teacher.next("welcome");
    teacher.send({ type: "start" });
    const a = new Client({ type: "hello", role: "student", code, token: token(9), name: "Dan" });
    await a.next("welcome");
    a.send({ type: "join", groupId: 0 });
    await a.next("group");
    a.send({ type: "at", stationId: "kladky" });
    await a.next("station", (m) => m.state.timer.running);
    skew += 1100;
    a.send({ type: "attempt", stationId: "kladky" });
    expect((await a.next("notice")).notice.text).toBe("Čas vypršel!");
    // The teacher grants more time.
    teacher.send({ type: "addTime", groupId: 0, stationId: "kladky", sec: 300 });
    await a.next("station", (m) => m.cause === "sync" && m.state.timer.elapsedMs < 1000);
    a.send({ type: "attempt", stationId: "kladky" });
    const r = await a.next("station", (m) => m.cause === "attempt");
    expect(r.state.last?.outcome.result).toBe("sila");
    teacher.close();
    a.close();
  });
});

describe("lecturer accounts", () => {
  it("register, login, own rooms, CSV access", async () => {
    const reg = await fetch(`${base}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "lektor@example.cz", password: "tajneheslo", name: "Jana Lektorová" }),
    });
    expect(reg.status).toBe(200);
    const cookie = reg.headers.get("set-cookie")!.split(";")[0];
    const dupe = await fetch(`${base}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "LEKTOR@example.cz", password: "tajneheslo", name: "X" }),
    });
    expect(dupe.status).toBe(409);
    const badLogin = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "lektor@example.cz", password: "spatneheslo" }),
    });
    expect(badLogin.status).toBe(401);

    const created = await fetch(`${base}/api/rooms`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: "{}" });
    const { code } = (await created.json()) as CreateRoomResponse;
    const list = (await (await fetch(`${base}/api/rooms`, { headers: { cookie } })).json()) as { code: string }[];
    expect(list.map((r) => r.code)).toContain(code);

    // The owner opens the room as teacher with the cookie alone.
    const t = new Client({ type: "hello", role: "teacher", code }, { cookie });
    await t.next("welcome");
    t.close();

    expect((await fetch(`${base}/api/rooms/${code}/results.csv`)).status).toBe(403);
    const csv = await fetch(`${base}/api/rooms/${code}/results.csv`, { headers: { cookie } });
    expect(csv.status).toBe(200);
    expect(await csv.text()).toContain("Skupina 1");
    expect((await fetch(`${base}/api/rooms`)).status).toBe(401);
  });
});
