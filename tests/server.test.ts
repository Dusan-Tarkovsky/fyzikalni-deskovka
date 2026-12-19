// End-to-end: real HTTP + WebSocket server with an in-memory database.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { ClientMessage, CreateRoomResponse, ServerMessage } from "../src/shared/protocol";
import { startServer, type RunningServer } from "../src/server/server";
import { radioCode } from "../src/shared/radio";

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

  it("every member has their own task; the team goes on once everyone has solved theirs", async () => {
    const { code, hostToken } = await createRoom({ groupCount: 2, maxGroupSize: 2 });
    const teacher = new Client({ type: "hello", role: "teacher", code, hostToken });
    await teacher.next("welcome");
    const a = new Client({ type: "hello", role: "student", code, token: token(1), name: "Anička" });
    const b = new Client({ type: "hello", role: "student", code, token: token(2), name: "Bětka" });
    const c = new Client({ type: "hello", role: "student", code, token: token(3), name: "Cyril" });
    const aw = await a.next("welcome");
    const bw = await b.next("welcome");
    await c.next("welcome");
    // Duplicate name is refused.
    const dup = new Client({ type: "hello", role: "student", code, token: token(4), name: "anička" });
    await dup.next("error", (m) => m.code === "name_taken");

    a.send({ type: "join", groupId: 0 });
    await a.next("group", (m) => m.groupId === 0 && m.playerId === aw.playerId);
    b.send({ type: "join", groupId: 0 });
    await b.next("group", (m) => m.groupId === 0 && m.playerId === bw.playerId);
    c.send({ type: "join", groupId: 0 });
    await c.next("error", (m) => m.code === "group_full");
    c.send({ type: "join", groupId: 1 });
    await c.next("group", (m) => m.groupId === 1);

    // Every member of a group has a different task set.
    const seats = (await teacher.next("room", (m) => m.room.groups[0].seats.length === 2)).room.groups[0].seats;
    expect(seats.map((s) => s.variant).sort()).toEqual([0, 1]);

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

    // A valid change is Anička's own: Bětka's task is untouched.
    a.send({ type: "params", stationId: "paka", params: { xB: -0.8, L: 3 } });
    const own = await a.next("station", (m) => m.cause === "params");
    expect(own.playerId).toBe(aw.playerId);
    expect(own.state.params).toEqual({ xB: -0.8, L: 3 });

    // Bětka tries her own task with the default params (variant 2: m = 350 kg) and fails.
    b.send({ type: "attempt", stationId: "paka" });
    const bFail = await b.next("station", (m) => m.cause === "attempt");
    expect(bFail.playerId).toBe(bw.playerId);
    expect(bFail.state.last?.outcome.result).toBe("sila");
    expect(a.msgs.some((m) => m.type === "station" && m.playerId === bw.playerId)).toBe(false);

    // Anička solves hers; the team is not through yet, the next station stays locked.
    a.send({ type: "attempt", stationId: "paka" });
    const aOk = await a.next("station", (m) => m.cause === "attempt");
    expect(aOk.state.last?.outcome).toMatchObject({ result: "ok", ok: true });
    expect(aOk.state.solved).toBe(true);
    const half = await teacher.next("room", (m) => !!m.room.groups[0].seats.find((s) => s.playerId === aw.playerId)?.stations.paka?.solved);
    expect(half.room.groups[0].stations.paka?.solved).toBe(false);
    a.send({ type: "attempt", stationId: "hydraulika" });
    expect((await a.next("notice")).notice.text).toMatch(/celý tým/);

    // Bětka solves hers (once her failed attempt has played): the station counts for the team.
    skew += 2000;
    b.send({ type: "params", stationId: "paka", params: { xB: -0.8, L: 3 } });
    await b.next("station", (m) => m.cause === "params");
    b.send({ type: "attempt", stationId: "paka" });
    expect((await b.next("station", (m) => m.cause === "attempt")).state.solved).toBe(true);
    const view = await teacher.next("room", (m) => !!m.room.groups[0].stations.paka?.solved);
    expect(view.room.groups[0].stations.paka?.attempts).toBe(3);
    // While the animation runs, edits are refused.
    b.send({ type: "params", stationId: "paka", params: { xB: -1, L: 3 } });
    expect((await b.next("notice")).notice.text).toMatch(/doběhne/);

    // Raft is locked until the other four stations are solved.
    a.send({ type: "attempt", stationId: "vor" });
    expect((await a.next("notice")).notice.text).toMatch(/Vor můžete stavět/);

    // Reconnect with the same token resumes the same player and its own tasks.
    a.close();
    const a2 = new Client({ type: "hello", role: "student", code, token: token(1), name: "Anička" });
    const w2 = await a2.next("welcome");
    expect(w2.playerId).toBe(aw.playerId);
    const g = await a2.next("group");
    expect(g.playerId).toBe(aw.playerId);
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

  it("a member leaving completes the station for the rest; difficulty is per student", async () => {
    const { code, hostToken } = await createRoom({ groupCount: 1 });
    const teacher = new Client({ type: "hello", role: "teacher", code, hostToken });
    await teacher.next("welcome");
    const a = new Client({ type: "hello", role: "student", code, token: token(21), name: "Hana" });
    const b = new Client({ type: "hello", role: "student", code, token: token(22), name: "Ivan" });
    await a.next("welcome");
    const bw = await b.next("welcome");
    a.send({ type: "join", groupId: 0 });
    await a.next("group");
    b.send({ type: "join", groupId: 0 });
    await b.next("group");
    // Ivan picks the harder tasks.
    b.send({ type: "level", level: "hard" });
    const hv = await teacher.next("room", (m) => m.room.groups[0].seats.some((s) => s.level === "hard"));
    expect(hv.room.players.find((p) => p.id === bw.playerId)?.level).toBe("hard");
    teacher.send({ type: "start" });
    await a.next("room", (m) => m.room.phase === "running");
    a.send({ type: "params", stationId: "paka", params: { xB: -0.8, L: 3 } });
    await a.next("station", (m) => m.cause === "params");
    a.send({ type: "attempt", stationId: "paka" });
    await a.next("station", (m) => m.cause === "attempt");
    // Ivan has started: the difficulty is fixed now.
    b.send({ type: "attempt", stationId: "paka" });
    await b.next("station", (m) => m.cause === "attempt");
    b.send({ type: "level", level: "normal" });
    expect((await b.next("notice")).notice.text).toMatch(/nejde změnit/);
    // The teacher moves Ivan out: Hana alone has solved the station.
    teacher.send({ type: "assign", playerId: bw.playerId!, groupId: null });
    await teacher.next("room", (m) => !!m.room.groups[0].stations.paka?.solved);
    for (const x of [teacher, a, b]) x.close();
  });

  it("solving all five stations and calling the ship lets the group escape", async () => {
    const { code, hostToken } = await createRoom({ groupCount: 1 });
    const teacher = new Client({ type: "hello", role: "teacher", code, hostToken });
    await teacher.next("welcome");
    teacher.send({ type: "start" });
    const a = new Client({ type: "hello", role: "student", code, token: token(7), name: "Eva" });
    await a.next("welcome");
    a.send({ type: "join", groupId: 0 });
    await a.next("group");
    // The route is played in order: station 2 is locked until 1 is solved.
    a.send({ type: "attempt", stationId: "hydraulika" });
    expect((await a.next("notice")).notice.text).toMatch(/1\. stanoviště/);
    const solutions = [
      ["paka", { xB: -0.8, L: 3 }],
      ["hydraulika", { S1: 10, S2: 250 }],
      ["barely", { L: 5 }],
      ["kladky", { pevne: 2, volne: 2 }],
      ["vor", { pieces: ["sud", "sud", "sud"], built: true }],
    ] as const;
    for (const [stationId, params] of solutions) {
      if (stationId === "vor") {
        // The raft waits for the radio call from the mountain: a wrong frequency is only noise.
        a.send({ type: "attempt", stationId: "vor" });
        expect((await a.next("notice")).notice.text).toMatch(/záchrannou loď/);
        const right = radioCode(code, 0);
        a.send({ type: "radio", freq: right === "1234" ? "4321" : "1234" });
        expect((await a.next("notice")).notice.text).toMatch(/šum/);
        a.send({ type: "radio", freq: right });
        await a.next("room", (m) => m.room.groups[0].radioAt !== null);
      }
      a.send({ type: "params", stationId, params });
      await a.next("station", (m) => m.stationId === stationId && m.cause === "params");
      a.send({ type: "attempt", stationId });
      const r = await a.next("station", (m) => m.stationId === stationId && m.cause === "attempt");
      expect(r.state.last?.outcome.ok, stationId).toBe(true);
      // the next station opens for the team
      await a.next("room", (m) => !!m.room.groups[0].stations[stationId]?.solved);
    }
    const v = await teacher.next("room", (m) => m.room.groups[0].escapedAt !== null);
    expect(Object.values(v.room.groups[0].stations).every((s) => s?.solved)).toBe(true);
    // The escape clock stopped.
    expect(v.room.groups[0].clock.running).toBe(false);
    teacher.close();
    a.close();
  });

  it("the escape time limit refuses attempts once it ran out; the teacher can add time", async () => {
    const { code, hostToken } = await createRoom({ timeLimitSec: 1 });
    const teacher = new Client({ type: "hello", role: "teacher", code, hostToken });
    await teacher.next("welcome");
    teacher.send({ type: "start" });
    const a = new Client({ type: "hello", role: "student", code, token: token(9), name: "Dan" });
    await a.next("welcome");
    a.send({ type: "join", groupId: 0 });
    await a.next("group");
    skew += 1100;
    a.send({ type: "attempt", stationId: "paka" });
    expect((await a.next("notice")).notice.text).toMatch(/Čas vypršel/);
    // The teacher grants more time: five full minutes from now.
    teacher.send({ type: "addTime", groupId: 0, sec: 300 });
    const v = await a.next("room", (m) => m.room.groups[0].limitMs > 1000);
    expect(v.room.groups[0].limitMs - v.room.groups[0].clock.elapsedMs).toBeGreaterThan(299_000);
    a.send({ type: "attempt", stationId: "paka" });
    const r = await a.next("station", (m) => m.cause === "attempt");
    expect(r.state.last?.outcome.result).toBe("sila");
    teacher.close();
    a.close();
  });
});

describe("stored rooms", () => {
  it("rooms saved before personal tasks keep the team's solved stations", async () => {
    const { upgradeRoomData } = await import("../src/server/room");
    const now = 1_000_000;
    const old = {
      v: 1,
      code: "ABCDE",
      ownerId: null,
      hostHash: "x",
      createdAt: 0,
      settings: { title: "", groupCount: 1, maxGroupSize: 4, station3: "pristresek", timeLimitSec: 600, order: "free", raftLast: true },
      phase: "running",
      startedAt: now - 60_000,
      endedAt: null,
      players: [{ id: "p1", tokenHash: "h", name: "A", groupId: 0, at: null, joinedAt: 0 }],
      groups: [{ id: 0, variant: 2, stations: { paka: { solved: true, solvedAt: now - 1000 }, hydraulika: { solved: false } }, escapedAt: null }],
      banned: [],
    };
    const d = upgradeRoomData(old, now);
    expect(d.v).toBe(2);
    expect(d.settings.route).toEqual(["paka", "hydraulika", "pristresek", "kladky", "vor"]);
    expect(d.settings.timeLimitSec).toBe(45 * 60);
    expect(d.groups[0].solved).toEqual({ paka: now - 1000 });
    expect(d.groups[0].acc).toBe(60_000);
    expect(d.players[0].level).toBeNull();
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
