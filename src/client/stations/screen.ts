// Station screen: hosts one StationView in the shared stage and wraps it with the task panel, action buttons,
// status line, attempt log, timer, and the graph + notes drawer (unlocked after success). State comes from a
// StationBackend: the room connection, or a local one for offline preview.
import type { StationStateView, Notice, AttemptView } from "../../shared/room";
import type { Outcome, Tone } from "../../shared/stations/types";
import { mmss } from "../../shared/format";
import type { Stage } from "../render/stage";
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
  /** Per-station time limit in ms (0 = none). */
  timeLimitMs(): number;
  /** Why editing is impossible right now (room paused, spectator…), or null. */
  blocked(): string | null;
  subscribe(fn: (ev: StationEvent) => void): () => void;
  setParams(params: unknown): void;
  attempt(): void;
  reset(): void;
}

export interface StationScreenOptions {
  stage: Stage;
  client: StationClient;
  variantIndex: number;
  backend: StationBackend;
  /** Header extras: group name etc. */
  subtitle: string;
  onBack(): void;
}

const TONE_CLASS: Record<Tone, string> = { neutral: "tone-neutral", work: "tone-work", ok: "tone-ok", warn: "tone-warn", bad: "tone-bad" };

export class StationScreen {
  readonly el: HTMLElement;
  private view: StationView<unknown, Outcome>;
  private state: StationStateView | null = null;
  private params: unknown;
  private playing = false;
  private statusEl = h("div", { class: "status" });
  private logEl = h("ol", { class: "log" });
  private timerEl = h("div", { class: "timer" });
  private solvedEl = h("div", { class: "solved-badge", text: "Vyřešeno ✓" });
  private actionBtn: HTMLButtonElement;
  private resetBtn: HTMLButtonElement;
  private drawerBtn: HTMLButtonElement;
  private drawer: HTMLElement;
  private graphHost = h("div", { class: "graph-host" });
  private timerBase = { elapsedMs: 0, running: false, at: performance.now() };
  private unsub: () => void;
  private tick: number;
  private sendTimer: number | null = null;
  private pendingSend: unknown = undefined;
  private lastSend = 0;

  constructor(private o: StationScreenOptions) {
    const { client, stage, variantIndex } = o;
    const def = client.def;
    const variant = def.variants[variantIndex];
    this.params = def.defaultParams(variant);
    this.view = client.create({
      variant,
      variantIndex,
      canvas: stage.canvas,
      camera: stage.camera,
      setParams: (p) => this.localEdit(p),
      live: (html, tone) => this.setStatus(html, tone ?? "work"),
      locked: () => this.isLocked(),
      setOrbit: (on) => {
        stage.controls.enabled = on && this.view.camera.orbit !== false;
      },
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
        h("h3", { text: `Skupina ${variantIndex + 1} – zadání` }),
        h("div", { class: "task-text", html: this.view.info() }),
      ),
      h("section", { class: "controls" }, this.view.controls),
      h("div", { class: "actions" }, this.actionBtn, this.resetBtn),
      this.statusEl,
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
    stage.show({ scene: this.view.scene, camera: this.view.camera, update: (dt, t) => this.view.update(dt, t) });
    document.body.classList.add("with-panel");
    this.unsub = o.backend.subscribe((ev) => this.onEvent(ev));
    this.tick = window.setInterval(() => this.refresh(), 250);
    this.refresh();
  }

  dispose(): void {
    this.unsub();
    window.clearInterval(this.tick);
    window.clearTimeout(this.sendTimer ?? undefined);
    this.flushSend();
    this.view.dispose();
    disposeTree(this.view.scene);
    document.body.classList.remove("with-panel");
    this.o.stage.show(null);
    this.el.remove();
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
    this.timerBase = { elapsedMs: state.timer.elapsedMs, running: state.timer.running, at: performance.now() };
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
    const parsed = def.parseParams(p, def.variants[this.o.variantIndex]);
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

  private remainingMs(): number | null {
    const limit = this.o.backend.timeLimitMs();
    if (!limit) return null;
    const b = this.timerBase;
    const elapsed = b.elapsedMs + (b.running ? performance.now() - b.at : 0);
    return limit - elapsed;
  }

  private isLocked(): boolean {
    if (this.playing) return true;
    if (this.state?.phase === "running") return true;
    if (this.o.backend.blocked()) return true;
    return false;
  }

  private refresh(): void {
    const left = this.remainingMs();
    const timeOver = left !== null && left <= 0 && !this.state?.solved;
    if (this.state?.solved && !this.playing) setChildren(this.timerEl, "Vyřešeno za ", h("b", { text: mmss(this.timerBase.elapsedMs) }));
    else if (left === null) this.timerEl.textContent = "";
    else if (timeOver) setChildren(this.timerEl, h("b", { class: "tone-bad", text: "Čas vypršel!" }));
    else setChildren(this.timerEl, "Zbývající čas: ", h("b", { text: mmss(left) }));
    this.timerEl.classList.toggle("urgent", left !== null && left > 0 && left < 60_000);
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
