// Student game: join a room, pick a group, then walk the group's island. Stations stand on the island and are
// synced with the group through the server; walking up to one and pressing E opens it. Overlays for the pause, the
// escape and the end of the game.
import { mmss } from "../../shared/format";
import { blockReason, groupName, type GroupView, type RoomView } from "../../shared/room";
import { stationDef } from "../../shared/stations";
import type { StationId } from "../../shared/stations/types";
import type { Stage } from "../render/stage";
import type { Peer, SiteState } from "../render/world";
import { RoomClient } from "../room-client";
import { backdrop } from "./backdrop";
import { MEMBER_COLORS, routeStations, storage, toast } from "./common";
import { h, setChildren } from "./dom";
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
  private receivedAt = performance.now();
  private tick: number;
  private dismissed = "";

  constructor(
    private stage: Stage,
    code: string,
    name: string,
  ) {
    this.rc = new RoomClient({ type: "hello", role: "student", code, token: storage.token(), name });
    this.rc.notices = (n, stationId) => {
      if (!stationId || !this.session?.openStationId) toast(n.text, n.tone === "ok" ? "ok" : n.tone === "bad" ? "bad" : "warn");
    };
    this.rc.onPos = () => this.syncPeers();
    this.el.append(this.hud, this.overlay);
    this.unsub = this.rc.subscribe(() => {
      this.receivedAt = performance.now();
      this.render();
    });
    this.tick = window.setInterval(() => this.renderHud(), 1000);
    this.render();
  }

  dispose(): void {
    this.unsub();
    window.clearInterval(this.tick);
    this.session?.dispose();
    this.deco?.dispose();
    this.rc.close();
  }

  private get group(): GroupView | null {
    const me = this.rc.me;
    return me && me.groupId !== null ? (this.rc.room?.groups[me.groupId] ?? null) : null;
  }

  /** The group's island; rebuilt when the group, its task variant or the route changes. */
  private ensureSession(r: RoomView, g: GroupView): IslandSession {
    const key = `${g.id}|${g.variant}|${r.settings.station3}`;
    if (this.session && key === this.sessionKey) return this.session;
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
      variantIndex: g.variant,
      backendFor: (id) => this.rc.backend(g.id, id),
      subtitle: `${groupName(g.id)} · ${r.settings.title || "Trosečníci mechaniky"}`,
      player: { name: me.name, color },
      canOpen: (id) => this.canOpen(id),
      onAt: (id) => {
        this.rc.send({ type: "at", stationId: id });
        this.renderHud();
      },
      onMove: (x, z, rr) => this.rc.send({ type: "pos", x, z, r: rr }),
    });
    if (me.pos) session.world.placePlayer(me.pos[0], me.pos[1], me.pos[2]);
    this.el.insertBefore(session.el, this.overlay);
    this.session = session;
    return session;
  }

  private canOpen(id: StationId): string | null {
    const r = this.rc.room;
    const g = this.group;
    if (!r || !g) return "Připojování…";
    if (r.phase === "lobby") return "Hra ještě nezačala – počkejte na učitele.";
    if (r.phase === "paused") return "Hra je pozastavená.";
    // After the end the stations can still be looked at (read-only).
    return blockReason("running", r.settings, (s) => !!g.stations[s]?.solved, id);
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
        this.session.dispose();
        this.session = null;
        this.sessionKey = "";
      }
      if (!this.deco) this.deco = backdrop(this.stage);
      this.hud.replaceChildren();
      this.showOverlay(this.groupPicker(r));
      return;
    }
    const session = this.ensureSession(r, g);
    const states = new Map<StationId, SiteState>();
    for (const st of routeStations(r.settings)) {
      const solved = !!g.stations[st.id]?.solved;
      const routeLock = blockReason("running", r.settings, (id) => !!g.stations[id]?.solved, st.id);
      states.set(st.id, solved ? "solved" : routeLock || r.phase === "lobby" ? "locked" : "open");
    }
    session.setStates(states);
    this.syncPeers();
    this.renderHud();
    this.renderOverlay(r, g);
  }

  private renderHud(): void {
    const r = this.rc.room;
    const g = this.group;
    if (!r || !g || this.session?.openStationId) {
      this.hud.replaceChildren();
      return;
    }
    const members = r.players.filter((p) => p.groupId === g.id);
    const limit = r.settings.timeLimitSec * 1000;
    const chips = routeStations(r.settings).map((st) => {
      const s = g.stations[st.id];
      const ms = s ? s.timer.elapsedMs + (s.timer.running ? performance.now() - this.receivedAt : 0) : 0;
      const routeLock = blockReason("running", r.settings, (id) => !!g.stations[id]?.solved, st.id);
      const cls = s?.solved ? "chip-ok" : routeLock ? "chip-locked" : s?.opened ? "chip-open" : "";
      const sub = s?.solved ? "✓" : s?.opened && limit ? mmss(Math.max(0, limit - ms)) : routeLock ? "🔒" : "";
      return h("div", { class: `chip ${cls}`, title: st.title }, h("b", { text: String(st.number) }), h("span", { class: "chip-title", text: st.title }), sub ? h("small", { text: sub }) : null);
    });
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
      r.phase === "lobby" ? h("div", { class: "hud-banner", text: "Čekáme, až učitel spustí hru. Zatím si můžete projít ostrov." }) : null,
      this.rc.status !== "open" ? h("div", { class: "hud-net", text: "Obnovuji spojení se serverem…" }) : null,
    );
  }

  private renderOverlay(r: RoomView, g: GroupView): void {
    if (this.session?.openStationId) return this.hideOverlay();
    if (g.escapedAt !== null)
      return this.showOverlay(
        h(
          "div",
          { class: "card celebrate" },
          h("div", { class: "big-emoji", text: "⛵" }),
          h("h2", { text: "Unikli jste z ostrova!" }),
          h("p", { text: `${groupName(g.id)} postavila vor a vyplula k záchraně${r.startedAt ? ` za ${mmss(g.escapedAt - r.startedAt)}` : ""}.` }),
          h("button", { class: "btn", text: "Prohlédnout ostrov", attrs: { type: "button" }, on: { click: () => this.hideOverlay() } }),
        ),
        true,
      );
    if (r.phase === "paused")
      return this.showOverlay(h("div", { class: "card" }, h("h2", { text: "⏸ Hra je pozastavená" }), h("p", { text: "Učitel hru na chvíli zastavil. Čas na stanovištích stojí." })));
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
