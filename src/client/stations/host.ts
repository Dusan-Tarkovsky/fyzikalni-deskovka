// Station host: one station standing on the island, showing the player's own task there (every member of a group has
// a task of their own). When the player opens the station it shows the task panel with action buttons, status, the
// team's progress, attempt log, the escape time left, and the graph + notes drawer (unlocked after success).
// State comes from a StationBackend: the room connection, or a local one for offline preview.
import type { StationStateView, Notice, AttemptView, Level } from "../../shared/room";
import { variantOf, type Outcome, type Tone } from "../../shared/stations/types";
import { mmss } from "../../shared/format";
import type { Stage } from "../render/stage";
import type { World } from "../render/world";
import { disposeTree } from "../render/kit";
import { h, setChildren } from "../ui/dom";
import { renderGraph } from "../ui/graph";
import type { StationClient, StationView } from "./types";

export type StationEvent =
  | { kind: "state"; state: StationStateView; cause: "params" | "attempt" | "reset" | "sync"; by: string | null; serverNow: number }
  | { kind: "notice"; notice: Notice };

export interface StationBackend {
  /** Id of this client (to skip echoes of own parameter edits); null for spectators. */
  readonly me: string | null;
  /** Time left for the group's escape from the island (null: no limit). */
  timeLeftMs(): number | null;
  /** Why editing is impossible right now (room paused, spectator…), or null. */
  blocked(): string | null;
  /** The team at this station: each member and whether their own task here is solved (omit offline). */
  team?(): { name: string; solved: boolean; me: boolean }[];
  subscribe(fn: (ev: StationEvent) => void): () => void;
  setParams(params: unknown): void;
  attempt(): void;
  reset(): void;
}

export interface StationHostOptions {
  stage: Stage;
  world: World;
  client: StationClient;
  variantIndex: number;
  /** Difficulty of the player's tasks (default classic). */
  level?: Level;
  backend: StationBackend;
  /** Header extras: group name etc. */
  subtitle: string;
  onBack(): void;
}

const TONE_CLASS: Record<Tone, string> = { neutral: "tone-neutral", work: "tone-work", ok: "tone-ok", warn: "tone-warn", bad: "tone-bad" };

export class StationHost {
  /** Panel UI, attached to the page while the station is open. */
  readonly el: HTMLElement;
  private active = false;
  private unUpdate: () => void;
  private view: StationView<unknown, Outcome>;
  private state: StationStateView | null = null;
  private params: unknown;
  private playing = false;
  private statusEl = h("div", { class: "status" });
  private logEl = h("ol", { class: "log" });
  private timerEl = h("div", { class: "timer" });
  private teamEl = h("div", { class: "team-status hidden" });
  private variant: unknown;
  private solvedEl = h("div", { class: "solved-badge", text: "Vyřešeno ✓" });
  private actionBtn: HTMLButtonElement;
  private resetBtn: HTMLButtonElement;
  private drawerBtn: HTMLButtonElement;
  private drawer: HTMLElement;
  private graphHost = h("div", { class: "graph-host" });
  private unsub: () => void;
  private tick: number;
  private sendTimer: number | null = null;
  private pendingSend: unknown = undefined;
  private lastSend = 0;

  constructor(private o: StationHostOptions) {
    const { client, stage, variantIndex, world } = o;
    const def = client.def;
    const level = o.level ?? "normal";
    const variant = variantOf(def, level, variantIndex);
    this.variant = variant;
    this.params = def.defaultParams(variant);
    this.view = client.create({
      variant,
      variantIndex,
      root: world.stationRoot(def.id),
      canvas: stage.canvas,
      camera: stage.camera,
      setParams: (p) => this.localEdit(p),
      live: (html, tone) => this.setStatus(html, tone ?? "work"),
      locked: () => this.isLocked(),
      active: () => this.active,
      setOrbit: (on) => stage.holdOrbit(!on),
    });
    this.actionBtn = h("button", { class: "btn btn-primary", text: client.actionLabel, attrs: { type: "button" }, on: { click: () => this.o.backend.attempt() } });
    this.resetBtn = h("button", { class: "btn", text: "Reset", attrs: { type: "button" }, on: { click: () => this.o.backend.reset() } });
    this.drawerBtn = h("button", { class: "btn btn-ghost", text: "📈 Graf a zápis", attrs: { type: "button", disabled: true }, on: { click: () => this.toggleDrawer(true) } });
    this.drawer = h(
      "div",
      { class: "drawer hidden" },
      h(
        "div",
        { class: "drawer-card" },
        h("button", { class: "drawer-close", text: "×", attrs: { type: "button", "aria-label": "Zavřít" }, on: { click: () => this.toggleDrawer(false) } }),
        this.graphHost,
        client.graphText ? h("div", { class: "graph-text", html: client.graphText }) : null,
        client.theory ? h("details", { class: "theory" }, h("summary", { text: "📒 Zápis do sešitu" }), h("div", { html: client.theory })) : null,
      ),
    );
    const panel = h(
      "aside",
      { class: "station-panel" },
      h(
        "section",
        { class: "task" },
        h("h3", null, `Tvoje zadání ${variantIndex + 1}`, level === "hard" ? h("span", { class: "level-tag", text: "🔥 těžší" }) : null),
        h("div", { class: "task-text", html: this.view.info() }),
      ),
      h("section", { class: "controls" }, this.view.controls),
      h("div", { class: "actions" }, this.actionBtn, this.resetBtn),
      this.statusEl,
      this.teamEl,
      h("section", { class: "log-wrap" }, h("h4", { text: "Záznam pokusů" }), this.logEl),
      h("div", { class: "panel-foot" }, this.drawerBtn),
    );
    const top = h(
      "header",
      { class: "station-top" },
      h("button", { class: "btn btn-back", text: "← Ostrov", attrs: { type: "button" }, on: { click: () => this.o.onBack() } }),
      h("div", { class: "station-title" }, h("span", { class: "station-no", text: String(def.number) }), h("span", { text: def.title })),
      h("div", { class: "station-sub", text: o.subtitle }),
      this.solvedEl,
      this.timerEl,
    );
    this.el = h("div", { class: "station-screen" }, top, panel, this.drawer);
    this.view.setParams(this.params);
    this.setStatus(client.idleStatus, "neutral");
    this.unUpdate = world.addUpdater((dt, t) => this.view.update(dt, t));
    this.unsub = o.backend.subscribe((ev) => this.onEvent(ev));
    this.tick = window.setInterval(() => this.active && this.refresh(), 250);
    this.refresh();
  }

  get id() {
    return this.o.client.def.id;
  }

  get isOpen(): boolean {
    return this.active;
  }

  /** Open the station: camera flies to it, the panel appears (the caller mounts `el`). */
  open(): void {
    if (this.active) return;
    this.active = true;
    document.body.classList.add("with-panel");
    this.o.world.setFocus(this.id, this.view.camera);
    this.refresh();
  }

  /** Back to walking: camera returns to the player, the panel is removed. */
  close(): void {
    if (!this.active) return;
    this.active = false;
    this.flushSend();
    this.toggleDrawer(false);
    document.body.classList.remove("with-panel");
    this.el.remove();
    this.o.world.setFocus(null);
    this.view.setLocked(true);
  }

  dispose(): void {
    this.close();
    this.unsub();
    this.unUpdate();
    window.clearInterval(this.tick);
    window.clearTimeout(this.sendTimer ?? undefined);
    this.flushSend();
    this.view.dispose();
    const root = this.o.world.stationRoot(this.id);
    for (const c of [...root.children]) {
      root.remove(c);
      disposeTree(c);
    }
  }

  // ----- state -----

  private onEvent(ev: StationEvent): void {
    if (ev.kind === "notice") {
      this.setStatus(ev.notice.text, ev.notice.tone);
      return;
    }
    const { state, cause } = ev;
    const prev = this.state;
    this.state = state;
    const mine = ev.by !== null && ev.by === this.o.backend.me;
    if (cause === "attempt" && state.last) {
      this.params = state.last.params;
      this.view.setParams(this.params);
      this.runAttempt(state.last);
    } else if (cause === "reset") {
      this.playing = false;
      this.view.reset();
      this.setStatus(this.o.client.idleStatus, "neutral");
    } else if (cause === "params") {
      if (prev?.phase === "done" && state.phase === "idle" && !this.playing) {
        this.view.reset();
        this.setStatus(this.o.client.idleStatus, "neutral");
      }
      if (!mine) {
        this.params = state.params;
        this.view.setParams(this.params);
      }
    } else if (!this.playing) {
      // Initial sync / reconnect: show the current situation without animating.
      this.params = state.params;
      this.view.setParams(this.params);
      if (state.phase !== "idle" && state.last) {
        this.view.showEnd(state.last.outcome, state.last.params);
        this.setStatus(state.last.report.status, state.last.report.tone);
      } else {
        this.view.reset();
        this.setStatus(this.o.client.idleStatus, "neutral");
      }
      this.renderLog();
    }
    if (!this.playing) this.renderLog();
    this.refresh();
  }

  private async runAttempt(a: AttemptView): Promise<void> {
    this.playing = true;
    this.refresh();
    const running = this.o.client.runningStatus?.(a.outcome) ?? "Pracujeme…";
    this.setStatus(running, "work");
    await this.view.play(a.outcome, a.params);
    if (this.state?.last?.n !== a.n) return; // superseded by a newer attempt or reset
    this.playing = false;
    // The server settles running → done lazily; the animation's end is that moment for this client.
    if (this.state.phase === "running") this.state = { ...this.state, phase: "done" };
    this.setStatus(a.report.status, a.report.tone);
    this.renderLog();
    this.refresh();
  }

  private localEdit(p: unknown): void {
    if (this.isLocked()) return;
    const def = this.o.client.def;
    const parsed = def.parseParams(p, this.variant);
    if (parsed === null) return;
    if (this.state?.phase === "done") {
      this.state = { ...this.state, phase: "idle" };
      this.view.reset();
      this.setStatus(this.o.client.idleStatus, "neutral");
    }
    this.params = parsed;
    this.view.setParams(parsed);
    this.queueSend(parsed);
    this.refresh();
  }

  /** Throttle parameter sync while dragging (≤ ~12/s, trailing edge always sent). */
  private queueSend(p: unknown): void {
    this.pendingSend = p;
    const wait = 80 - (performance.now() - this.lastSend);
    if (wait <= 0) this.flushSend();
    else if (this.sendTimer === null) this.sendTimer = window.setTimeout(() => this.flushSend(), wait);
  }

  private flushSend(): void {
    this.sendTimer = null;
    if (this.pendingSend === undefined) return;
    this.o.backend.setParams(this.pendingSend);
    this.pendingSend = undefined;
    this.lastSend = performance.now();
  }

  // ----- presentation -----


  private isLocked(): boolean {
    if (!this.active || this.playing) return true;
    if (this.state?.phase === "running") return true;
    if (this.o.backend.blocked()) return true;
    return false;
  }

  private refresh(): void {
    const left = this.o.backend.timeLeftMs();
    const timeOver = left !== null && left <= 0 && !this.state?.solved;
    if (left === null) this.timerEl.textContent = "";
    else if (left <= 0) setChildren(this.timerEl, h("b", { class: "tone-bad", text: "⏰ Čas vypršel!" }));
    else setChildren(this.timerEl, "⏳ Na útěk zbývá ", h("b", { text: mmss(left) }));
    this.timerEl.classList.toggle("urgent", left !== null && left > 0 && left < 3 * 60_000);
    this.renderTeam();
    const locked = this.isLocked();
    this.view.setLocked(locked);
    const blocked = this.o.backend.blocked();
    this.actionBtn.disabled = locked || timeOver;
    this.actionBtn.title = blocked ?? (timeOver ? "Čas vypršel" : "");
    this.resetBtn.disabled = this.playing || !!blocked || this.state?.phase === "running";
    const solved = !!this.state?.solved && !this.playing;
    this.solvedEl.classList.toggle("hidden", !solved);
    const unlockable = !!(this.o.client.graphText || this.o.client.theory || this.view.graph);
    this.drawerBtn.classList.toggle("hidden", !unlockable);
    this.drawerBtn.disabled = !solved;
    this.drawerBtn.title = solved ? "" : "Odemkne se po úspěšném vyřešení";
    if (!this.drawer.classList.contains("hidden")) this.renderGraph();
  }

  /** Who in the team has solved their task here; the next station opens once everyone has. */
  private renderTeam(): void {
    const team = this.o.backend.team?.() ?? [];
    const show = team.length > 1;
    this.teamEl.classList.toggle("hidden", !show);
    if (!show) return;
    const mine = !!this.state?.solved && !this.playing;
    const waiting = team.filter((m) => !m.solved && !m.me).map((m) => m.name);
    const key = JSON.stringify([team, mine]);
    if (this.teamEl.dataset.key === key) return;
    this.teamEl.dataset.key = key;
    setChildren(
      this.teamEl,
      h("div", { class: "team-row" }, h("b", { text: "Tým: " }), ...team.map((m) => h("span", { class: `team-chip ${m.solved ? "ok" : ""}`, text: `${m.solved ? "✓" : "…"} ${m.me ? "ty" : m.name}` }))),
      mine && waiting.length ? h("small", { text: `Máš hotovo! Ještě chybí: ${waiting.join(", ")}. Pomozte si – dál půjdete, až to vyřeší celý tým.` }) : null,
    );
  }

  private lastGraphKey = "";
  private renderGraph(): void {
    if (!this.view.graph) return;
    const key = JSON.stringify(this.params);
    if (key === this.lastGraphKey) return;
    this.lastGraphKey = key;
    setChildren(this.graphHost, renderGraph(this.view.graph(this.params)));
  }

  private toggleDrawer(open: boolean): void {
    this.drawer.classList.toggle("hidden", !open);
    if (open) {
      this.lastGraphKey = "";
      this.renderGraph();
    }
  }

  private setStatus(html: string, tone: Tone): void {
    this.statusEl.className = `status ${TONE_CLASS[tone]}`;
    this.statusEl.innerHTML = html;
  }

  private renderLog(): void {
    const list = this.state?.attempts ?? [];
    // While an attempt animates its log line is held back (the legacy stations logged at the end).
    const shown = this.playing && list.length && list[list.length - 1].n === this.state?.last?.n ? list.slice(0, -1) : list;
    setChildren(
      this.logEl,
      ...shown
        .slice()
        .reverse()
        .map((a) =>
          h(
            "li",
            { class: TONE_CLASS[a.report.tone] },
            h("span", { class: "log-n", text: `Pokus ${a.n}` }),
            h("span", { class: "log-text", html: a.report.log ?? "" }),
            h("span", { class: "log-by", text: a.by }),
          ),
        ),
    );
    if (!shown.length) setChildren(this.logEl, h("li", { class: "log-empty", text: "Zatím žádný pokus." }));
  }
}
