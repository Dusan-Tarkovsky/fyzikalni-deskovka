// Contract between the station framework (host.ts) and one station's 3D content + controls.
//
// Stations live physically on the island: the framework creates every station of the route once, puts its content
// (ctx.root, local coordinates) at the station's site, and keeps it in sync with the group even while nobody has it
// open. The world provides sky, lights, terrain, sea and vegetation; a station adds only its own apparatus and the
// local ground details the island terrain does not have (see world.ts SITE_SHAPES for the terrain under each site).
//
// Flow: synced parameters arrive via setParams (also right after creation). The station's controls call
// ctx.setParams on every user edit (the framework applies it locally at once, validates it with def.parseParams and
// syncs it to the group). When anyone presses the action button the server evaluates the attempt and every group
// member's view gets play(outcome); late joiners get showEnd(outcome). After reset() the content shows the idle state
// for the current params.
import type { Group, PerspectiveCamera } from "three";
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
  /** True while editing is not allowed (station not open, animation running, time over, room paused, spectator). */
  locked(): boolean;
  /** True while this station is open (camera at the station, panel shown). Scene pointer handlers must ignore
   *  events (including hover effects) while it is false: the canvas is shared with the walking player. */
  active(): boolean;
  /** Parent of all station content, in station-local coordinates (origin on the station's ground, y up). */
  root: Group;
  /** For scene picking/dragging. */
  canvas: HTMLCanvasElement;
  camera: PerspectiveCamera;
  /** Turn camera orbiting off while the station handles a drag in the scene. */
  setOrbit(enabled: boolean): void;
}

export interface StationView<P, O extends Outcome> {
  /** Camera when the station is open, in station-local coordinates. */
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
  /** Called every frame, also while the station is not open (other group members may be running an attempt). */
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
