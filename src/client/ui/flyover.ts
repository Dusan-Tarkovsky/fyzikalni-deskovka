// Fly-over after the intro (about 25 s, can be skipped): from high above the island the camera visits the five
// stations of the route in order, each with a big badge (number, icon, what waits there), then flies down behind the
// player. The stations stay visible, only the people are hidden. Borrows the island's scene like the intro.
import { Vector3, type Scene } from "three";
import type { StationId } from "../../shared/stations/types";
import type { CameraSpec, Stage, StageView } from "../render/stage";
import { siteToWorld, type World } from "../render/world";
import { h } from "./dom";

const OPEN = 3.2; // the first shot: the whole island from above
const TRAVEL = 2.0; // flight between two stations
const HOLD = 2.4; // looking at a station
const LAND = 2.2; // the final flight down to the player

const STOP: Record<StationId, { icon: string; text: string }> = {
  paka: { icon: "🥫", text: "Zásoby z vraku" },
  hydraulika: { icon: "📻", text: "Vysílačka ve vraku letadla" },
  barely: { icon: "🛢️", text: "Barel s pitnou vodou" },
  pristresek: { icon: "⛺", text: "Přístřešek na zásoby" },
  stavba: { icon: "⛺", text: "Přístřešek na zásoby" },
  kladky: { icon: "📦", text: "Nouzová bedna v rokli" },
  vor: { icon: "🛶", text: "Vor – cesta domů" },
};

const ss = (k: number) => {
  const u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
};

interface Key {
  cam: Vector3;
  look: Vector3;
  /** Station badge shown while looking at this key (null: none). */
  stop: { n: number; icon: string; text: string } | null;
}

export interface FlyoverOptions {
  stage: Stage;
  world: World;
  host: HTMLElement;
  route: StationId[];
  onDone(): void;
  /** Start this many seconds in (previews). */
  startAt?: number;
}

export class Flyover implements StageView {
  readonly scene: Scene;
  readonly camera: CameraSpec = { position: [0, 60, 60], target: [0, 0, 0], fov: 50, orbit: false };
  private t = 0;
  private done = false;
  private keys: Key[] = [];
  private shown = -2;
  private end: number;
  private ui = {
    root: h("div", { class: "intro" }),
    badge: h("div", { class: "fly-badge" }),
    sub: h("p", { class: "intro-sub" }),
    skip: h("button", { class: "intro-skip", text: "Přeskočit ▸", attrs: { type: "button" } }),
  };

  constructor(private o: FlyoverOptions) {
    const w = o.world;
    this.scene = w.scene;
    const cam = o.stage.camera.position.clone();
    const look = o.stage.controls.target.clone();
    // 0: where the intro left the camera; 1: the whole island from above
    this.keys.push({ cam, look, stop: null });
    this.keys.push({ cam: new Vector3(14, 62, 58), look: new Vector3(0, 0, -2), stop: null });
    o.route.forEach((id, i) => {
      const s = w.site(id);
      if (!s) return;
      this.keys.push({
        cam: siteToWorld(s, new Vector3(0.6, 7.5, 13)),
        look: siteToWorld(s, new Vector3(0, 1, 0)),
        stop: { n: i + 1, ...STOP[id] },
      });
    });
    this.end = OPEN + (this.keys.length - 2) * (TRAVEL + HOLD);

    w.setCinematic(true, true);
    const ui = this.ui;
    ui.skip.addEventListener("click", () => this.finish());
    ui.root.append(h("div", { class: "intro-bar intro-bar-top" }), h("div", { class: "intro-bar intro-bar-bottom" }, ui.sub), ui.badge, ui.skip);
    o.host.append(ui.root);
    o.stage.show(this);
    this.t = o.startAt ?? 0;
    this.update(0, 0);
  }

  dispose(): void {
    if (this.done) return;
    this.done = true;
    this.ui.root.remove();
    const w = this.o.world;
    w.setCinematic(false);
    // fly from wherever the camera is down behind the player
    if (this.o.stage.current === this) w.start(LAND);
  }

  private finish(): void {
    if (this.done) return;
    this.dispose();
    this.o.onDone();
  }

  /** Camera and target at time t: the opening flight up, then travel + hold per station. */
  private pose(t: number): { cam: Vector3; look: Vector3; key: number; holding: boolean } {
    const K = this.keys;
    let from = 0;
    let to = 1;
    let u = ss(t / OPEN);
    let hold = 0;
    if (t >= OPEN) {
      const i = Math.min(K.length - 2, Math.floor((t - OPEN) / (TRAVEL + HOLD)));
      const local = t - OPEN - i * (TRAVEL + HOLD);
      from = i + 1;
      to = i + 2;
      u = ss(local / TRAVEL);
      hold = Math.max(0, local - TRAVEL);
    }
    const a = K[from];
    const b = K[to];
    const cam = a.cam.clone().lerp(b.cam, u);
    // an arc over the hills between two stations
    if (from > 0) cam.y += Math.sin(Math.PI * u) * 9;
    const look = a.look.clone().lerp(b.look, u);
    // while holding, drift slowly around the station
    if (hold > 0) {
      const off = cam.clone().sub(look);
      off.applyAxisAngle(new Vector3(0, 1, 0), hold * 0.07).multiplyScalar(1 - hold * 0.03);
      cam.copy(look).add(off);
    }
    return { cam, look, key: u > 0.6 ? to : from, holding: hold > 0 || u > 0.6 };
  }

  update(dt: number, time: number): void {
    if (this.done) return;
    this.t += dt;
    const t = this.t;
    if (t >= this.end) {
      this.finish();
      return;
    }
    const p = this.pose(t);
    const c = this.o.stage.camera;
    c.position.copy(p.cam);
    c.lookAt(p.look);
    this.o.stage.controls.target.copy(p.look);
    this.o.world.scenery(time, p.look, c.position.clone());

    // the badge of the station in view, the subtitle at the start and at the end
    const stop = p.holding ? this.keys[p.key].stop : null;
    const show = stop ? p.key : t < OPEN + TRAVEL ? -1 : -3;
    if (show !== this.shown) {
      this.shown = show;
      const ui = this.ui;
      ui.badge.classList.remove("show");
      ui.sub.classList.remove("show");
      if (stop) {
        ui.badge.replaceChildren(
          h("span", { class: "fly-num", text: String(stop.n) }),
          h("span", { class: "fly-icon", text: stop.icon }),
          h("span", { class: "fly-text" }, h("small", { text: `Úkol ${stop.n} z ${this.o.route.length}` }), h("b", { text: stop.text })),
        );
        void ui.badge.offsetWidth;
        ui.badge.classList.add("show");
      }
      const line = show === -1 ? `Tohle je váš ostrov. Čeká vás na něm ${this.o.route.length} úkolů.` : stop?.n === this.o.route.length ? "Až splníte všechno, vor vás odveze domů. Hodně štěstí!" : "";
      ui.sub.textContent = line;
      if (line) {
        void ui.sub.offsetWidth;
        ui.sub.classList.add("show");
      }
    }
  }
}
