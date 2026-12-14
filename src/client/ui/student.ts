// Student game: join a room, pick a group, then the island hub; clicking a site opens its station (synced with the
// group through the server). Overlays for waiting, pause, the escape, and the end of the game.
import { mmss } from "../../shared/format";
import { blockReason, groupName, type GroupView, type RoomView } from "../../shared/room";
import { stationDef } from "../../shared/stations";
import type { StationId } from "../../shared/stations/types";
import { Island, type SiteState } from "../render/island";
import type { Stage } from "../render/stage";
import { RoomClient } from "../room-client";
import { STATION_CLIENTS } from "../stations";
import { StationScreen } from "../stations/screen";
import { MEMBER_COLORS, routeStations, storage, toast } from "./common";
import { h, setChildren } from "./dom";

export class StudentScreen {
  readonly el = h("div", { class: "student" });
  private rc: RoomClient;
  private island: Island | null = null;
  private station: { id: StationId; screen: StationScreen; groupId: number } | null = null;
  private hud = h("div", { class: "hud" });
  private overlay = h("div", { class: "overlay hidden" });
  private unsub: () => void;
  private opening = false;
  private routeKey = "";
  private receivedAt = performance.now();
  private tick: number;

  constructor(
    private stage: Stage,
    code: string,
    name: string,
  ) {
    this.rc = new RoomClient({ type: "hello", role: "student", code, token: storage.token(), name });
    this.rc.notices = (n, stationId) => {
      if (!stationId || !this.station) toast(n.text, n.tone === "ok" ? "ok" : n.tone === "bad" ? "bad" : "warn");
    };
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
    this.closeStation(false);
    this.island?.dispose();
    this.stage.show(null);
    this.stage.controls.autoRotate = false;
    this.rc.close();
  }

  private get group(): GroupView | null {
    const me = this.rc.me;
    return me && me.groupId !== null ? (this.rc.room?.groups[me.groupId] ?? null) : null;
  }

  private ensureIsland(r: RoomView): Island {
    if (!this.island) {
      this.island = new Island(this.stage.canvas, () => this.stage.camera, (id) => this.openStation(id));
      this.stage.show(this.island);
    }
    const key = r.settings.station3;
    if (key !== this.routeKey) {
      this.routeKey = key;
      this.island.setRoute(routeStations(r.settings));
    }
    return this.island;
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
    const island = this.ensureIsland(r);
    const g = this.group;
    // Moved to another group / removed from the group while a station was open.
    if (this.station && this.station.groupId !== g?.id) this.closeStation(false);
    this.stage.controls.autoRotate = !g;
    this.stage.controls.autoRotateSpeed = 0.4;
    if (g) {
      const members = r.players.filter((p) => p.groupId === g.id);
      island.setPresence(members.filter((p) => p.online).map((p) => ({ id: p.id, name: p.name, at: p.at, color: MEMBER_COLORS[members.indexOf(p) % MEMBER_COLORS.length] })));
      const states = new Map<StationId, SiteState>();
      for (const st of routeStations(r.settings)) {
        const solved = !!g.stations[st.id]?.solved;
        const routeLock = blockReason("running", r.settings, (id) => !!g.stations[id]?.solved, st.id);
        states.set(st.id, solved ? "solved" : routeLock ? "locked" : "open");
      }
      island.setStates(states);
      island.setEscaped(g.escapedAt !== null);
    } else {
      island.setPresence([]);
    }
    this.renderHud();
    this.renderOverlay(r, g);
  }

  private renderHud(): void {
    const r = this.rc.room;
    const g = this.group;
    if (!r || !g || this.station) {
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
      return h(
        "button",
        { class: `chip ${cls}`, attrs: { type: "button", title: st.title }, on: { click: () => this.openStation(st.id) } },
        h("b", { text: String(st.number) }),
        h("span", { class: "chip-title", text: st.title }),
        sub ? h("small", { text: sub }) : null,
      );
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
      r.phase === "running" && !g.escapedAt ? h("div", { class: "hud-hint", text: "Klikněte na stanoviště na ostrově." }) : null,
      this.rc.status !== "open" ? h("div", { class: "hud-net", text: "Obnovuji spojení se serverem…" }) : null,
    );
  }

  private renderOverlay(r: RoomView, g: GroupView | null): void {
    if (this.station) return this.hideOverlay();
    if (!g) return this.showOverlay(this.groupPicker(r));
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
    if (r.phase === "lobby")
      return this.showOverlay(
        h(
          "div",
          { class: "card" },
          h("h2", { text: `Jste ve skupině ${g.id + 1}` }),
          h("p", { text: "Počkejte, až učitel spustí hru. Mezitím se domluvte, kdo bude co ovládat – stanoviště sdílíte celá skupina." }),
          h("button", { class: "btn btn-ghost", text: "Změnit skupinu", attrs: { type: "button" }, on: { click: () => this.rc.send({ type: "leave" }) } }),
        ),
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

  private dismissed = "";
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

  // ---------- stations ----------

  private openStation(id: StationId): void {
    const r = this.rc.room;
    const g = this.group;
    if (!r || !g || this.station || this.opening) return;
    if (r.phase === "lobby") return toast("Hra ještě nezačala.", "warn");
    const routeLock = blockReason("running", r.settings, (s) => !!g.stations[s]?.solved, id);
    if (routeLock) return toast(routeLock, "warn");
    const client = STATION_CLIENTS[id];
    this.rc.send({ type: "at", stationId: id });
    this.opening = true;
    const focus = this.island?.focusOf(id);
    if (focus) this.stage.flyTo(focus.position, focus.target, 0.8);
    window.setTimeout(() => {
      this.opening = false;
      const g2 = this.group;
      if (!g2 || g2.id !== g.id) return;
      const screen = new StationScreen({
        stage: this.stage,
        client,
        variantIndex: g2.variant,
        backend: this.rc.backend(g2.id, id),
        subtitle: `${groupName(g2.id)} · ${r.settings.title || "Trosečníci mechaniky"}`,
        onBack: () => this.closeStation(true),
      });
      this.station = { id, screen, groupId: g2.id };
      this.el.append(screen.el);
      this.render();
    }, focus ? 750 : 0);
  }

  private closeStation(sendAt: boolean): void {
    if (!this.station) return;
    this.station.screen.dispose();
    this.station = null;
    if (sendAt) this.rc.send({ type: "at", stationId: null });
    if (this.island) this.stage.show(this.island);
    this.render();
  }
}
