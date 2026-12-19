// Student game: join a room, pick a group and the difficulty, then walk the group's island. Every member has their own
// task at each station (synced with the server); walking up to one and pressing E opens it. The team goes on along the
// route once everyone has solved their task. Overlays for the pause, the time running out, the escape and the end.
import { mmss } from "../../shared/format";
import { LEVEL_TEXT, TIME_UP, blockReason, groupName, routeOf, type GroupView, type Level, type RoomView } from "../../shared/room";
import { stationDef } from "../../shared/stations";
import type { StationId } from "../../shared/stations/types";
import type { Stage } from "../render/stage";
import type { Peer, SiteState } from "../render/world";
import { RoomClient } from "../room-client";
import { backdrop } from "./backdrop";
import { MEMBER_COLORS, routeStations, storage, toast } from "./common";
import { h, setChildren } from "./dom";
import { Intro } from "./intro";
import { Flyover } from "./flyover";
import { Journal } from "./journal";
import { journalState } from "../../shared/journal";
import { radioBlock, radioCode, radioWorks } from "../../shared/radio";
import { RadioHud } from "./radio";
import { ShipCall } from "./ship-call";
import { Rescue, type RescueCredits } from "./rescue";
import { StationScene, hasStationScene } from "./station-scene";
import { stationItem } from "../../shared/journal";
import { IslandSession } from "./island-session";

export class StudentScreen {
  readonly el = h("div", { class: "student" });
  private rc: RoomClient;
  private session: IslandSession | null = null;
  private sessionKey = "";
  private deco: { dispose(): void } | null = null;
  private hud = h("div", { class: "hud" });
  private overlay = h("div", { class: "overlay hidden" });
  private unsub: () => void;
  private tick: number;
  private dismissed = "";
  /** The intro, then the fly-over that follows it. */
  private intro: { dispose(): void } | null = null;
  private journal: Journal | null = null;
  private radio: RadioHud | null = null;
  private shipCall: ShipCall | null = null;
  private rescue: Rescue | null = null;
  private stationScene: StationScene | null = null;
  /** Stations solved when this device last looked (null: not yet), and the scenes still to play. */
  private knownSolved: Set<StationId> | null = null;
  private sceneQueue: StationId[] = [];
  /** The student reopened the difficulty card in the lobby. */
  private choosingLevel = false;

  constructor(
    private stage: Stage,
    private code: string,
    name: string,
  ) {
    this.rc = new RoomClient({ type: "hello", role: "student", code, token: storage.token(), name });
    this.rc.notices = (n, stationId) => {
      if (!stationId || !this.session?.openStationId) toast(n.text, n.tone === "ok" ? "ok" : n.tone === "bad" ? "bad" : "warn");
    };
    this.rc.onPos = () => this.syncPeers();
    this.el.append(this.hud, this.overlay);
    this.unsub = this.rc.subscribe(() => {
      this.render();
    });
    this.tick = window.setInterval(() => {
      this.renderHud();
      // the escape time just ran out: the overlay says so
      const r = this.rc.room;
      const g = this.group;
      const left = this.timeLeft();
      if (r && g && this.rc.me?.level && left !== null && left <= 0) this.renderOverlay(r, g);
    }, 1000);
    this.render();
  }

  dispose(): void {
    this.unsub();
    window.clearInterval(this.tick);
    this.intro?.dispose();
    this.shipCall?.dispose();
    this.rescue?.dispose();
    this.stationScene?.dispose();
    this.journal?.dispose();
    this.radio?.dispose();
    this.session?.dispose();
    this.deco?.dispose();
    this.rc.close();
  }

  private get group(): GroupView | null {
    const me = this.rc.me;
    return me && me.groupId !== null ? (this.rc.room?.groups[me.groupId] ?? null) : null;
  }

  /** The player's own task set in the group (variant + difficulty). */
  private get seat() {
    return this.group?.seats.find((s) => s.playerId === this.rc.playerId) ?? null;
  }

  /** The group's island; rebuilt when the group, the player's tasks or the route changes. */
  private ensureSession(r: RoomView, g: GroupView): IslandSession {
    const seat = this.seat;
    const key = `${g.id}|${seat?.variant}|${seat?.level}|${r.settings.route.join()}`;
    if (this.session && key === this.sessionKey) return this.session;
    this.intro?.dispose();
    this.intro = null;
    this.shipCall?.dispose();
    this.shipCall = null;
    this.rescue?.dispose();
    this.rescue = null;
    this.stationScene?.dispose();
    this.stationScene = null;
    this.knownSolved = null;
    this.sceneQueue = [];
    this.journal?.dispose();
    this.radio?.dispose();
    this.session?.dispose();
    this.deco?.dispose();
    this.deco = null;
    this.sessionKey = key;
    const members = r.players.filter((p) => p.groupId === g.id);
    const me = this.rc.me!;
    const color = MEMBER_COLORS[Math.max(0, members.findIndex((p) => p.id === me.id)) % MEMBER_COLORS.length];
    const session = new IslandSession({
      stage: this.stage,
      route: routeStations(r.settings),
      variantIndex: seat?.variant ?? 0,
      level: seat?.level ?? "normal",
      backendFor: (id) => this.rc.backend(g.id, id),
      subtitle: `${groupName(g.id)} · ${r.settings.title || "Trosečníci mechaniky"}`,
      player: { name: me.name, color },
      canOpen: (id) => this.canOpen(id),
      onAt: (id) => {
        this.rc.send({ type: "at", stationId: id });
        // back on the island: a scene for a station solved just now may play
        if (id === null) this.render();
        else this.renderHud();
      },
      onMove: (x, z, rr) => this.rc.send({ type: "pos", x, z, r: rr }),
    });
    if (me.pos) session.world.placePlayer(me.pos[0], me.pos[1], me.pos[2]);
    this.el.insertBefore(session.el, this.overlay);
    this.journal = new Journal({ storageKey: `tm.journal.${this.code}.${g.id}` });
    this.el.insertBefore(this.journal.el, this.overlay);
    this.radio = new RadioHud({
      world: session.world,
      code: radioCode(r.code, g.id),
      storageKey: `tm.radio.${this.code}.${g.id}`,
      onCall: (freq) => this.rc.send({ type: "radio", freq }),
    });
    this.el.insertBefore(this.radio.el, this.overlay);
    this.session = session;
    return session;
  }

  /** The plane-crash intro, once per room on this device, as soon as the teacher has started the game. */
  private maybeIntro(r: RoomView): void {
    const session = this.session;
    if (this.busy() || !session || session.openStationId || r.phase === "lobby" || r.phase === "ended") return;
    const key = `tm.intro.${this.code}`;
    if (localStorage.getItem(key)) return;
    // Marked at the start: a reconnect or reload does not replay it.
    localStorage.setItem(key, "1");
    const done = () => {
      this.intro = null;
      this.render();
    };
    this.intro = new Intro({
      stage: this.stage,
      world: session.world,
      host: this.el,
      onDone: () => {
        this.intro = new Flyover({ stage: this.stage, world: session.world, host: this.el, route: routeOf(r.settings), onDone: done });
      },
    });
    this.renderHud();
  }

  /** The rescue ship answered: every member of the group sees the call once (on this device). */
  private maybeShipCall(g: GroupView): void {
    const session = this.session;
    if (!g.radioAt || this.busy() || !session || session.openStationId) return;
    const key = `tm.ship.${this.code}.${g.id}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    this.radio?.update({ works: true, done: true, visible: false, blocked: null });
    this.shipCall = new ShipCall({
      stage: this.stage,
      world: session.world,
      host: this.el,
      onDone: () => {
        this.shipCall = null;
        this.render();
      },
    });
  }

  /** The group escaped: the raft sails to the ship and the credits roll, once per device (or again on request). */
  private maybeRescue(r: RoomView, g: GroupView, again = false): void {
    const session = this.session;
    if (g.escapedAt === null || this.busy() || !session || session.openStationId) return;
    const key = `tm.rescue.${this.code}.${g.id}`;
    if (localStorage.getItem(key) && !again) return;
    localStorage.setItem(key, "1");
    this.hideOverlay();
    this.radio?.update({ works: true, done: true, visible: false, blocked: null });
    this.rescue = new Rescue({
      stage: this.stage,
      world: session.world,
      host: this.el,
      credits: this.credits(r, g),
      onDone: () => {
        this.rescue = null;
        this.render();
        // the credits already said it: no "you escaped" card right after them
        this.hideOverlay();
      },
    });
    this.renderHud();
  }

  /** A cinematic is playing (the intro or fly-over, a station scene, the ship's call, the rescue). */
  private busy(): boolean {
    return !!(this.intro || this.shipCall || this.rescue || this.stationScene);
  }

  /** Stations solved since this device joined get their short scene, played once back on the island. */
  private maybeStationScene(r: RoomView, g: GroupView): void {
    const solved = routeOf(r.settings).filter((id) => g.stations[id]?.solved);
    if (!this.knownSolved) {
      // joining or reloading: what was already solved is not replayed
      this.knownSolved = new Set(solved);
      return;
    }
    for (const id of solved)
      if (!this.knownSolved.has(id)) {
        this.knownSolved.add(id);
        if (hasStationScene(id)) this.sceneQueue.push(id);
      }
    const session = this.session;
    if (!this.sceneQueue.length || this.busy() || !session || session.openStationId) return;
    const station = this.sceneQueue.shift()!;
    const members = r.players.filter((p) => p.groupId === g.id);
    this.stationScene = new StationScene({
      stage: this.stage,
      world: session.world,
      host: this.el,
      station,
      colors: members.map((_, i) => MEMBER_COLORS[i % MEMBER_COLORS.length]),
      onDone: () => {
        this.stationScene = null;
        this.render();
      },
    });
    this.renderHud();
  }

  private credits(r: RoomView, g: GroupView): RescueCredits {
    const members = r.players.filter((p) => p.groupId === g.id);
    const done = routeStations(r.settings)
      .filter((st) => g.stations[st.id]?.solved)
      .map((st) => ({ icon: stationItem(st.id).icon, text: st.title }));
    if (g.radioAt) done.splice(Math.max(0, done.length - 1), 0, { icon: "📡", text: "Spojení se záchrannou lodí Aurora" });
    return {
      group: groupName(g.id),
      time: g.escapedAt ? mmss(g.clock.elapsedMs) : null,
      members: members.map((p, i) => ({ name: p.name, color: MEMBER_COLORS[i % MEMBER_COLORS.length] })),
      done,
    };
  }

  private canOpen(id: StationId): string | null {
    const r = this.rc.room;
    const g = this.group;
    if (!r || !g) return "Připojování…";
    if (r.phase === "lobby") return "Hra ještě nezačala – počkejte na učitele.";
    if (r.phase === "paused") return "Hra je pozastavená.";
    // After the end the stations can still be looked at (read-only).
    const why = blockReason("running", r.settings, (s) => !!g.stations[s]?.solved, id, !!g.radioAt);
    const i = r.settings.route.indexOf(id);
    const prev = i > 0 ? r.settings.route[i - 1] : null;
    if (why && prev && !g.stations[prev]?.solved) {
      // Waiting for teammates: who still has to solve the station before
      const missing = g.seats.filter((s) => !s.stations[prev]?.solved).map((s) => (s.playerId === this.rc.playerId ? "ty" : (r.players.find((p) => p.id === s.playerId)?.name ?? "?")));
      if (missing.length && !missing.includes("ty")) return `Čeká se, až ${i}. stanoviště vyřeší i ${missing.join(", ")}.`;
    }
    return why;
  }

  /** Escape time left now (null: no limit or escaped). */
  private timeLeft(): number | null {
    const g = this.group;
    return g ? this.rc.timeLeft(g.id) : null;
  }

  private syncPeers(): void {
    const r = this.rc.room;
    const g = this.group;
    if (!r || !g || !this.session) return;
    const members = r.players.filter((p) => p.groupId === g.id);
    const peers: Peer[] = [];
    members.forEach((p, i) => {
      if (p.id === this.rc.playerId || !p.online || !p.pos) return;
      peers.push({ id: p.id, name: p.name, color: MEMBER_COLORS[i % MEMBER_COLORS.length], x: p.pos[0], z: p.pos[1], r: p.pos[2] });
    });
    this.session.setPeers(peers);
  }

  private render(): void {
    const r = this.rc.room;
    if (!r) {
      const err = this.rc.lastError;
      this.hud.replaceChildren();
      this.showOverlay(
        h(
          "div",
          { class: "card" },
          h("h2", { text: err ? "Nelze se připojit" : "Připojování…" }),
          err ? h("p", { text: err.message }) : h("p", { class: "muted", text: "Hledáme vaši místnost." }),
          err ? h("a", { class: "btn btn-primary", text: "← Zpět", attrs: { href: `/?kod=${encodeURIComponent(location.pathname.split("/").pop() ?? "")}` } }) : null,
        ),
      );
      return;
    }
    const g = this.group;
    if (!g) {
      // No group yet: island backdrop and the group picker.
      if (this.session) {
        this.shipCall?.dispose();
        this.shipCall = null;
        this.rescue?.dispose();
        this.rescue = null;
        this.stationScene?.dispose();
        this.stationScene = null;
        this.knownSolved = null;
        this.sceneQueue = [];
        this.journal?.dispose();
        this.journal = null;
        this.radio?.dispose();
        this.radio = null;
        this.session.dispose();
        this.session = null;
        this.sessionKey = "";
      }
      if (!this.deco) this.deco = backdrop(this.stage);
      this.hud.replaceChildren();
      this.showOverlay(this.groupPicker(r));
      return;
    }
    // The difficulty comes first (once; in the lobby it can still be changed).
    if (!this.rc.me?.level) {
      this.hud.replaceChildren();
      if (!this.deco && !this.session) this.deco = backdrop(this.stage);
      this.showOverlay(this.levelPicker(r));
      return;
    }
    if (this.deco && !this.session) {
      this.deco.dispose();
      this.deco = null;
    }
    const session = this.ensureSession(r, g);
    const states = new Map<StationId, SiteState>();
    for (const st of routeStations(r.settings)) {
      const solved = !!g.stations[st.id]?.solved;
      const routeLock = blockReason("running", r.settings, (id) => !!g.stations[id]?.solved, st.id, !!g.radioAt);
      states.set(st.id, solved ? "solved" : routeLock || r.phase === "lobby" ? "locked" : "open");
    }
    session.setStates(states);
    this.syncPeers();
    this.maybeIntro(r);
    this.maybeStationScene(r, g);
    this.maybeShipCall(g);
    this.maybeRescue(r, g);
    this.renderHud();
    this.renderOverlay(r, g);
  }

  private renderHud(): void {
    const r = this.rc.room;
    const g = this.group;
    this.renderJournal();
    this.renderRadio();
    // Nothing over an open station, over a cinematic or before the difficulty is picked.
    if (!r || !g || this.session?.openStationId || this.busy() || !this.rc.me?.level) {
      this.hud.replaceChildren();
      return;
    }
    const members = r.players.filter((p) => p.groupId === g.id);
    const chips = routeStations(r.settings).map((st) => {
      const s = g.stations[st.id];
      const routeLock = blockReason("running", r.settings, (id) => !!g.stations[id]?.solved, st.id, !!g.radioAt);
      const cls = s?.solved ? "chip-ok" : routeLock ? "chip-locked" : s?.opened ? "chip-open" : "";
      // the station the team is on: how many members have solved their task there
      const done = g.seats.filter((x) => x.stations[st.id]?.solved).length;
      const sub = s?.solved ? "✓" : routeLock ? "🔒" : g.seats.length > 1 ? `${done}/${g.seats.length}` : "";
      return h("div", { class: `chip ${cls}`, title: st.title }, h("b", { text: String(st.number) }), h("span", { class: "chip-title", text: st.title }), sub ? h("small", { text: sub }) : null);
    });
    // The radio call from the mountain, between station 4 and the raft.
    const works = radioWorks(r.settings, (id) => !!g.stations[id]?.solved);
    chips.splice(
      4,
      0,
      h(
        "div",
        { class: `chip ${g.radioAt ? "chip-ok" : works ? "chip-open" : "chip-locked"}`, title: "Spojení se záchrannou lodí z vrcholu hory" },
        h("b", { text: "📡" }),
        h("span", { class: "chip-title", text: "Hora – spojení s lodí" }),
        h("small", { text: g.radioAt ? "✓" : works ? "⛰️" : "🔒" }),
      ),
    );
    setChildren(
      this.hud,
      h(
        "div",
        { class: "hud-card hud-group" },
        h("div", { class: "hud-title" }, h("b", { text: groupName(g.id) }), h("span", { class: "muted small", text: r.settings.title ? ` · ${r.settings.title}` : "" })),
        h(
          "ul",
          { class: "hud-members" },
          ...members.map((p, i) =>
            h(
              "li",
              { class: p.online ? "" : "offline" },
              h("i", { class: "swatch", style: { background: `#${MEMBER_COLORS[i % MEMBER_COLORS.length].toString(16).padStart(6, "0")}` } }),
              h("span", { text: p.name + (p.id === this.rc.playerId ? " (ty)" : "") }),
              h("small", { class: "muted", text: p.online ? (p.at ? ` · ${stationDef(p.at).number}. stanoviště` : " · na ostrově") : " · offline" }),
            ),
          ),
        ),
      ),
      h("div", { class: "hud-card hud-route" }, ...chips),
      this.clockCard(r, g),
      r.phase === "lobby"
        ? h(
            "div",
            { class: "hud-banner" },
            "Čekáme, až učitel spustí hru. Zatím si můžete projít ostrov. ",
            h("button", {
              class: "btn btn-small",
              text: `Obtížnost: ${LEVEL_TEXT[this.rc.me?.level ?? "normal"]} · změnit`,
              attrs: { type: "button" },
              on: {
                click: () => {
                  this.choosingLevel = true;
                  this.render();
                },
              },
            }),
          )
        : null,
      this.rc.status !== "open" ? h("div", { class: "hud-net", text: "Obnovuji spojení se serverem…" }) : null,
    );
  }

  /** Time left for the escape (counts down from the start of the game; red in the last minutes). */
  private clockCard(r: RoomView, g: GroupView): HTMLElement | null {
    const left = this.timeLeft();
    if (left === null || r.phase === "lobby") return null;
    const cls = left <= 0 ? "hud-clock over" : left < 5 * 60_000 ? "hud-clock urgent" : "hud-clock";
    return h("div", { class: `hud-card ${cls}`, title: "Čas na útěk z ostrova" }, h("span", { text: left <= 0 ? "⏰" : "⏳" }), h("b", { text: left <= 0 ? "Čas vypršel" : mmss(left) }), g.escapedAt ? null : h("small", { text: "na útěk" }));
  }

  /** The field journal follows the group's progress; hidden in the lobby, over the intro and over a station. */
  private renderJournal(): void {
    const r = this.rc.room;
    const g = this.group;
    if (!r || !g || !this.journal) return;
    const solved = (id: StationId) => !!g.stations[id]?.solved;
    const state = journalState({
      route: r.settings.route,
      solved,
      raftOpen: blockReason("running", r.settings, solved, "vor", !!g.radioAt) === null,
      escaped: g.escapedAt !== null,
      code: radioCode(r.code, g.id),
      radioDone: g.radioAt !== null,
    });
    this.journal.update(state, r.phase !== "lobby" && !this.busy() && !this.session?.openStationId);
  }

  /** Signal meter and tuner, the beacon on the summit and the anchored ship. */
  private renderRadio(): void {
    const r = this.rc.room;
    const g = this.group;
    if (!r || !g || !this.radio || !this.session) return;
    const solved = (id: StationId) => !!g.stations[id]?.solved;
    const works = radioWorks(r.settings, solved);
    const done = g.radioAt !== null;
    if (!this.busy()) this.session.world.setRadio(done ? "done" : works ? "ready" : "none");
    this.radio.update({
      works,
      done,
      visible: r.phase === "running" && !this.busy() && !this.session.openStationId,
      blocked: radioBlock(r.settings, solved),
    });
  }

  private renderOverlay(r: RoomView, g: GroupView): void {
    if (this.session?.openStationId || this.busy()) return this.hideOverlay();
    if (this.choosingLevel && r.phase === "lobby") return this.showOverlay(this.levelPicker(r));
    this.choosingLevel = false;
    if (g.escapedAt !== null)
      return this.showOverlay(
        h(
          "div",
          { class: "card celebrate" },
          h("div", { class: "big-emoji", text: "⛵" }),
          h("h2", { text: "Unikli jste z ostrova!" }),
          h("p", { text: `${groupName(g.id)} postavila vor a vyplula k záchraně${r.startedAt ? ` za ${mmss(g.escapedAt - r.startedAt)}` : ""}.` }),
          h(
            "div",
            { style: { display: "flex", gap: "10px", "justify-content": "center", "flex-wrap": "wrap" } },
            h("button", { class: "btn", text: "🎬 Přehrát záchranu znovu", attrs: { type: "button" }, on: { click: () => this.maybeRescue(r, g, true) } }),
            h("button", { class: "btn", text: "Prohlédnout ostrov", attrs: { type: "button" }, on: { click: () => this.hideOverlay() } }),
          ),
        ),
        true,
      );
    const left = this.timeLeft();
    if (left !== null && left <= 0 && r.phase === "running")
      return this.showOverlay(
        h(
          "div",
          { class: "card" },
          h("div", { class: "big-emoji", text: "⏰" }),
          h("h2", { text: TIME_UP.replace(/^⏰ /, "") }),
          h("p", { text: `Vyřešená stanoviště: ${Object.values(g.stations).filter((s) => s?.solved).length} z 5. Učitel vám může přidat čas – pak se dá pokračovat.` }),
          h("button", { class: "btn", text: "Prohlédnout ostrov", attrs: { type: "button" }, on: { click: () => this.hideOverlay() } }),
        ),
        true,
      );
    if (r.phase === "paused")
      return this.showOverlay(h("div", { class: "card" }, h("h2", { text: "⏸ Hra je pozastavená" }), h("p", { text: "Učitel hru na chvíli zastavil. Čas na útěk stojí." })));
    if (r.phase === "ended")
      return this.showOverlay(
        h(
          "div",
          { class: "card" },
          h("h2", { text: "Hra skončila" }),
          h("p", { text: `Vyřešená stanoviště: ${Object.values(g.stations).filter((s) => s?.solved).length} z 5.` }),
          h("button", { class: "btn", text: "Prohlédnout ostrov", attrs: { type: "button" }, on: { click: () => this.hideOverlay() } }),
        ),
        true,
      );
    this.hideOverlay();
  }

  private showOverlay(content: HTMLElement, dismissible = false): void {
    const key = content.textContent ?? "";
    if (dismissible && this.dismissed === key) return this.hideOverlay();
    this.overlay.classList.remove("hidden");
    this.overlay.dataset.key = key;
    setChildren(this.overlay, content);
  }

  private hideOverlay(): void {
    if (!this.overlay.classList.contains("hidden")) this.dismissed = this.overlay.dataset.key ?? "";
    this.overlay.classList.add("hidden");
  }

  /** Classic or harder tasks: each student picks for themselves before the game. */
  private levelPicker(r: RoomView): HTMLElement {
    const cur = this.rc.me?.level ?? null;
    const pick = (level: Level) => {
      this.rc.send({ type: "level", level });
      this.choosingLevel = false;
      this.hideOverlay();
    };
    const option = (level: Level, emoji: string, text: string) =>
      h(
        "button",
        { class: `level-option ${cur === level ? "on" : ""}`, attrs: { type: "button" }, on: { click: () => pick(level) } },
        h("span", { class: "level-emoji", text: emoji }),
        h("b", { text: LEVEL_TEXT[level] }),
        h("small", { text }),
      );
    return h(
      "div",
      { class: "card picker level-picker" },
      h("h2", { text: "Jakou obtížnost si troufneš?" }),
      h("p", { class: "muted", text: `Každý v týmu má na stanovišti své vlastní zadání. Obtížnost si vybírá každý sám${r.phase === "lobby" ? " – do startu hry ji můžeš změnit." : "."}` }),
      h(
        "div",
        { class: "level-grid" },
        option("normal", "🙂", "Úlohy jako ve škole. Dobrý začátek."),
        option("hard", "🔥", "Víc veličin, méně nápověd a přesnější výpočty. Pro zkušené trosečníky."),
      ),
    );
  }

  private groupPicker(r: RoomView): HTMLElement {
    const me = this.rc.me;
    return h(
      "div",
      { class: "card picker" },
      h("h2", { text: `Ahoj, ${me?.name ?? ""}! Vyber si skupinu` }),
      h("p", { class: "muted", text: `Ve skupině může být nejvýš ${r.settings.maxGroupSize} studentů. Učitel tě může přesunout.` }),
      h(
        "div",
        { class: "picker-grid" },
        ...r.groups.map((g) => {
          const members = r.players.filter((p) => p.groupId === g.id);
          const full = members.length >= r.settings.maxGroupSize;
          return h(
            "button",
            { class: "picker-group", attrs: { type: "button", disabled: full }, on: { click: () => this.rc.send({ type: "join", groupId: g.id }) } },
            h("b", { text: groupName(g.id) }),
            h("small", { class: "muted", text: `${members.length}/${r.settings.maxGroupSize}${full ? " · plná" : ""}` }),
            h("span", { class: "picker-members", text: members.map((p) => p.name).join(", ") || "volno" }),
          );
        }),
      ),
    );
  }
}
