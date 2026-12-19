import "./styles.css";
import type { LecturerInfo } from "../shared/protocol";
import { DEFAULT_ROUTE, routeWith, type Level } from "../shared/room";
import { isStationId, stationDef } from "../shared/stations";
import { variantOf, type StationId } from "../shared/stations/types";
import { api } from "./net";
import { Stage } from "./render/stage";
import { LocalBackend } from "./stations/local";
import { backdrop } from "./ui/backdrop";
import { MEMBER_COLORS, navigate, normalizeCode, routeStations, storage } from "./ui/common";
import { h } from "./ui/dom";
import { Intro } from "./ui/intro";
import { Journal } from "./ui/journal";
import { journalState } from "../shared/journal";
import { RadioHud } from "./ui/radio";
import { ShipCall } from "./ui/ship-call";
import { Rescue } from "./ui/rescue";
import { Flyover } from "./ui/flyover";
import { StationScene } from "./ui/station-scene";
import { stationItem } from "../shared/journal";
import { IslandSession } from "./ui/island-session";
import { landing } from "./ui/landing";
import { lecturerPage } from "./ui/lecturer";
import { StudentScreen } from "./ui/student";
import { TeacherScreen } from "./ui/teacher";

const stage = new Stage(document.getElementById("stage")!);
const ui = document.getElementById("ui")!;

let me: LecturerInfo | null = null;
let current: { dispose(): void } | null = null;

function mount(el: HTMLElement, disposable?: { dispose(): void }): void {
  current?.dispose();
  current = disposable ?? null;
  ui.replaceChildren(el);
}

/**
 * Offline island (/?nahled=<id>&v=<0..3>&cas=<sec>[&tezsi]): walk around, every station runs locally; the given
 * station opens right away (with &tezsi the harder task set). Nothing is saved.
 */
function preview(id: string, variant: number, limitSec: number, level: Level = "normal"): void {
  if (!isStationId(id)) {
    mount(h("div", { class: "center" }, h("div", { class: "card", text: `Neznámé stanoviště: ${id}` })));
    return;
  }
  const v = Math.min(3, Math.max(0, variant | 0));
  const route = routeWith(id);
  current?.dispose();
  current = null;
  const session = new IslandSession({
    stage,
    route: routeStations({ route }),
    variantIndex: v,
    level,
    backendFor: (sid) => new LocalBackend(stationDef(sid), variantOf(stationDef(sid), level, v), limitSec * 1000),
    subtitle: `Náhled · zadání ${v + 1}${level === "hard" ? " · těžší" : ""} (offline, nic se neukládá)`,
    player: { name: "Náhled", color: MEMBER_COLORS[0] },
    canOpen: () => null,
  });
  session.setStates(new Map(route.map((r) => [r, "open"])));
  mount(session.el, session);
  session.openStation(id);
}

/**
 * Offline field journal (/?denik&n=<0..5>&s3=<station3>): the island with the journal and the inventory as if the
 * first n stations were solved. Starts as on the first visit (the journal is found and opens).
 */
function journalPreview(solvedCount: number, s3: string): void {
  current?.dispose();
  current = null;
  const route = routeWith(s3);
  const n = Math.min(5, Math.max(0, solvedCount | 0));
  const solved = (id: StationId) => route.indexOf(id) < n;
  const session = new IslandSession({
    stage,
    route: routeStations({ route }),
    variantIndex: 0,
    backendFor: (sid) => new LocalBackend(stationDef(sid), stationDef(sid).variants[0], 0),
    subtitle: "Náhled · polní deník (offline, nic se neukládá)",
    player: { name: "Náhled", color: MEMBER_COLORS[0] },
    canOpen: () => null,
  });
  session.setStates(new Map(route.map((id) => [id, solved(id) ? "solved" : "open"])));
  const storageKey = "tm.journal.nahled";
  localStorage.removeItem(`${storageKey}.seen`);
  localStorage.removeItem(`${storageKey}.logged`);
  const journal = new Journal({ storageKey });
  const state = journalState({ route, solved, raftOpen: n >= 4, escaped: n >= 5, code: "1472", radioDone: n >= 5 });
  const refresh = () => journal.update(state, !session.openStationId);
  const tick = window.setInterval(refresh, 500);
  refresh();
  mount(h("div", { class: "student" }, session.el, journal.el), {
    dispose() {
      window.clearInterval(tick);
      journal.dispose();
      session.dispose();
    },
  });
}

/**
 * Offline radio (/?vysilacka): stations 1–4 solved, the player below the summit, the radio works (frequency 147,2 MHz
 * in the journal). Tuning it right plays the rescue ship's call. /?lod plays the call right away.
 */
function radioPreview(callNow: boolean, startAt = 0, onTop = false): void {
  current?.dispose();
  current = null;
  const route = DEFAULT_ROUTE;
  const code = "1472";
  let done = false;
  const solved = (id: StationId) => id !== "vor";
  const session = new IslandSession({
    stage,
    route: routeStations({ route }),
    variantIndex: 0,
    backendFor: (sid) => new LocalBackend(stationDef(sid), stationDef(sid).variants[0], 0),
    subtitle: "Náhled · vysílačka (offline, nic se neukládá)",
    player: { name: "Náhled", color: MEMBER_COLORS[0] },
    canOpen: () => null,
  });
  session.setStates(new Map(route.map((id) => [id, solved(id) ? "solved" : "open"])));
  // below the summit (weak signal), or right on it (&vrchol)
  if (onTop) session.world.placePlayer(-14, -19.5, 1.6);
  else session.world.placePlayer(-13, -15.5, 1.6);
  const storageKey = "tm.journal.nahled-radio";
  for (const k of ["seen", "logged"]) localStorage.removeItem(`${storageKey}.${k}`);
  localStorage.removeItem("tm.radio.nahled.weak");
  const journal = new Journal({ storageKey });
  let call: ShipCall | null = null;
  const root = h("div", { class: "student" }, session.el, journal.el);
  const startCall = () => {
    done = true;
    call = new ShipCall({
      stage,
      world: session.world,
      host: root,
      startAt,
      onDone: () => {
        call = null;
        refresh();
      },
    });
    refresh();
  };
  const radio = new RadioHud({ world: session.world, code, storageKey: "tm.radio.nahled", onCall: () => window.setTimeout(startCall, 900) });
  root.append(radio.el);
  const refresh = () => {
    const visible = !session.openStationId && !call;
    journal.update(journalState({ route, solved, raftOpen: done, escaped: false, code, radioDone: done }), visible);
    radio.update({ works: true, done, visible, blocked: null });
    if (!call) session.world.setRadio(done ? "done" : "ready");
  };
  const tick = window.setInterval(refresh, 500);
  refresh();
  if (callNow) startCall();
  mount(root, {
    dispose() {
      window.clearInterval(tick);
      call?.dispose();
      radio.dispose();
      journal.dispose();
      session.dispose();
    },
  });
}

/** Offline rescue finale (/?zachrana&t=<s>&lidi=<1..4>): all stations solved, the raft sails to the ship, credits. */
function rescuePreview(startAt: number, crew: number): void {
  current?.dispose();
  current = null;
  const route = routeStations({ route: DEFAULT_ROUTE });
  const session = new IslandSession({
    stage,
    route,
    variantIndex: 0,
    backendFor: (sid) => new LocalBackend(stationDef(sid), stationDef(sid).variants[0], 0),
    subtitle: "Náhled · záchrana (offline)",
    player: { name: "Náhled", color: MEMBER_COLORS[0] },
    canOpen: () => null,
  });
  session.setStates(new Map(route.map((st) => [st.id, "solved"])));
  session.world.setRadio("done");
  const root = h("div", { class: "student" }, session.el);
  const names = ["Anička", "Tomáš", "Ema", "Vojta"];
  const done = route.map((st) => ({ icon: stationItem(st.id).icon, text: st.title }));
  done.splice(4, 0, { icon: "📡", text: "Spojení se záchrannou lodí Aurora" });
  let rescue: Rescue | null = null;
  const play = (t: number) => {
    rescue = new Rescue({
      stage,
      world: session.world,
      host: root,
      startAt: t,
      credits: {
        group: "Skupina 1",
        time: "38:12",
        members: names.slice(0, Math.min(4, Math.max(1, crew))).map((name, i) => ({ name, color: MEMBER_COLORS[i] })),
        done,
      },
      onDone: () => {
        rescue = null;
        const again = h("button", { class: "btn btn-primary", text: "🎬 Přehrát znovu", attrs: { type: "button" }, on: { click: () => (again.remove(), play(0)) } });
        again.style.cssText = "position:absolute;left:50%;top:16px;transform:translateX(-50%);z-index:9";
        root.append(again);
      },
    });
  };
  mount(root, {
    dispose() {
      rescue?.dispose();
      session.dispose();
    },
  });
  play(startAt);
}

/** Offline station scene (/?scena=<id>&t=<s>), replayable. */
function scenePreview(station: StationId, s3: string, startAt: number): void {
  current?.dispose();
  current = null;
  const route = routeStations({ route: routeWith(s3) });
  const session = new IslandSession({
    stage,
    route,
    variantIndex: 0,
    backendFor: (sid) => new LocalBackend(stationDef(sid), stationDef(sid).variants[0], 0),
    subtitle: "Náhled · scéna stanoviště (offline)",
    player: { name: "Náhled", color: MEMBER_COLORS[0] },
    canOpen: () => null,
  });
  session.setStates(new Map(route.map((st) => [st.id, "solved"])));
  let scene: StationScene | null = null;
  const play = (t: number) => {
    scene = new StationScene({
      stage,
      world: session.world,
      host: session.el,
      station,
      colors: MEMBER_COLORS.slice(0, 3),
      startAt: t,
      onDone: () => {
        scene = null;
        const again = h("button", { class: "btn btn-primary", text: "🎬 Přehrát znovu", attrs: { type: "button" }, on: { click: () => (again.remove(), play(0)) } });
        again.style.cssText = "position:absolute;left:50%;top:16px;transform:translateX(-50%);z-index:9";
        session.el.append(again);
      },
    });
  };
  mount(session.el, {
    dispose() {
      scene?.dispose();
      session.dispose();
    },
  });
  play(startAt);
}

/** Offline intro (/?uvod): the plane crash cinematic, then the offline island to walk around. */
function introPreview(onlyFly = false, flyAt = 0): void {
  current?.dispose();
  current = null;
  const session = new IslandSession({
    stage,
    route: routeStations({ route: DEFAULT_ROUTE }),
    variantIndex: 0,
    backendFor: (sid) => new LocalBackend(stationDef(sid), stationDef(sid).variants[0], 0),
    subtitle: "Náhled · úvod (offline, nic se neukládá)",
    player: { name: "Náhled", color: MEMBER_COLORS[0] },
    canOpen: () => null,
  });
  session.setStates(new Map(DEFAULT_ROUTE.map((r) => [r, "open"])));
  const route = DEFAULT_ROUTE;
  const flyover = (startAt = 0) => new Flyover({ stage, world: session.world, host: session.el, route, onDone: () => undefined, startAt });
  let scene: { dispose(): void } = onlyFly ? flyover(flyAt) : new Intro({ stage, world: session.world, host: session.el, onDone: () => (scene = flyover()) });
  mount(session.el, {
    dispose() {
      scene.dispose();
      session.dispose();
    },
  });
}

function route(): void {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const q = new URLSearchParams(location.search);
  document.body.className = "";
  const nahled = q.get("nahled");
  if (nahled) return preview(nahled, Number(q.get("v") ?? 0), Number(q.get("cas") ?? 0), q.has("tezsi") ? "hard" : "normal");
  if (q.has("uvod")) return introPreview();
  if (q.has("scena")) return scenePreview((q.get("scena") || "paka") as StationId, q.get("s3") ?? "barely", Number(q.get("t") ?? 0));
  if (q.has("prelet")) return introPreview(true, Number(q.get("t") ?? 0));
  if (q.has("zachrana")) return rescuePreview(Number(q.get("t") ?? 0), Number(q.get("lidi") ?? 4));
  if (q.has("vysilacka") || q.has("lod")) return radioPreview(q.has("lod"), Number(q.get("t") ?? 0), q.has("vrchol"));
  if (q.has("denik")) return journalPreview(Number(q.get("n") ?? 0), q.get("s3") ?? "barely");

  let m = /^\/hra\/([A-Za-z0-9]{4,8})$/.exec(path);
  if (m) {
    const code = normalizeCode(m[1]);
    const name = storage.name();
    if (!name) return navigate(`/?kod=${code}`);
    current?.dispose();
    current = null;
    const s = new StudentScreen(stage, code, name);
    return mount(s.el, s);
  }
  m = /^\/ucitel\/([A-Za-z0-9]{4,8})$/.exec(path);
  if (m) {
    document.body.classList.add("scroll");
    current?.dispose();
    current = null;
    const t = new TeacherScreen(normalizeCode(m[1]));
    return mount(t.el, t);
  }
  if (path === "/lektor") {
    document.body.classList.add("scroll");
    const bd = backdrop(stage);
    return mount(
      lecturerPage(me, (who) => {
        me = who;
        route();
      }),
      bd,
    );
  }
  const bd = backdrop(stage);
  mount(landing({ code: normalizeCode(q.get("kod") ?? ""), me, message: q.get("zprava") ?? undefined }), bd);
}

window.addEventListener("popstate", route);
// In-app links navigate without reloading.
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest?.("a");
  if (e.defaultPrevented || !a || a.target || a.hasAttribute("download") || a.getAttribute("href")?.startsWith("#") || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.preventDefault();
  navigate(url.pathname + url.search);
});

void api<LecturerInfo>("/api/auth/me")
  .then((x) => (me = x))
  .catch(() => (me = null))
  .finally(route);
