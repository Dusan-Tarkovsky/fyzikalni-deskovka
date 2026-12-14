// Contract between the station framework (screen.ts) and one station's 3D scene + controls.
//
// Flow: the framework creates the view once per opening. Synced parameters arrive via setParams (also right after
// creation). The station's controls call ctx.setParams on every user edit (the framework applies it locally at once,
// validates it with def.parseParams and syncs it to the group). When anyone presses the action button the server
// evaluates the attempt and every group member's view gets play(outcome); late joiners get showEnd(outcome).
// After reset() the scene shows the idle state for the current params.
import type { PerspectiveCamera, Scene } from "three";
import type { Outcome, StationDef, Tone } from "../../shared/stations/types";
import type { CameraSpec } from "../render/stage";
import type { GraphSpec } from "../ui/graph";

export interface StationCtx<V, P> {
  /** Task data of this group. */
  variant: V;
  /** 0..3 → "Skupina 1".."Skupina 4". */
  variantIndex: number;
  /** Propose new parameters (from a control or a scene drag). Ignored while locked. */
  setParams(p: P): void;
  /** Status line while an animation runs ("Pumpujeme… 3. pumpnutí"). */
  live(html: string, tone?: Tone): void;
  /** True while editing is not allowed (animation running, time over, room paused, spectator). */
  locked(): boolean;
  /** For scene picking/dragging. */
  canvas: HTMLCanvasElement;
  camera: PerspectiveCamera;
  /** Turn camera orbiting off while the station handles a drag in the scene. */
  setOrbit(enabled: boolean): void;
}

export interface StationView<P, O extends Outcome> {
  scene: Scene;
  camera: CameraSpec;
  /** Parameter widgets (built with ui/controls.ts). */
  controls: HTMLElement;
  /** Task statement for this group (trusted HTML). */
  info(): string;
  /** Apply synced params to the scene and widgets (must not call ctx.setParams). */
  setParams(p: P): void;
  /** Enable/disable widgets and scene dragging. */
  setLocked(locked: boolean): void;
  /** Animate an evaluated attempt; resolve when the animation has finished (≈ def.animMs). */
  play(o: O, p: P): Promise<void>;
  /** Jump straight to the end state of an attempt (late join, reconnect). */
  showEnd(o: O, p: P): void;
  /** Back to the idle scene for the current params. */
  reset(): void;
  update(dt: number, time: number): void;
  /** Graph unlocked after the station is solved (live with the current params); omit if the station has none. */
  graph?(p: P): GraphSpec;
  dispose(): void;
}

export interface StationClient<V = any, P = any, O extends Outcome = any> {
  def: StationDef<V, P, O>;
  /** Main action button ("Zvednout", "Pumpovat", …). */
  actionLabel: string;
  /** Status shown in the idle state ("Umístěte balvan, zvolte délku tyče a stiskněte Zvednout."). */
  idleStatus: string;
  /** Status while the attempt animates (default "Pracujeme…"). */
  runningStatus?(o: O): string;
  /** "Jak číst graf" box (trusted HTML). */
  graphText?: string;
  /** "Zápis do sešitu" (trusted HTML), unlocked after success. */
  theory?: string;
  create(ctx: StationCtx<V, P>): StationView<P, O>;
}
