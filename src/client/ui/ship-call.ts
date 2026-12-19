// Cinematic after the group tunes the right frequency on the mountain (~22 s, can be skipped): the castaways' mast on
// the summit sends radio waves over the sea, the rescue ship "Aurora" answers, and the camera pans from the ship over
// the shallows back to the raft's lagoon. Borrows the island's scene like the intro (people and stations hidden).
import { Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3, type Scene } from "three";
import type { CameraSpec, Stage, StageView } from "../render/stage";
import type { World } from "../render/world";
import { disposeTree } from "../render/kit";
import { h } from "./dom";

const T_WAVES = 5.5; // the waves leave the summit over the sea
const T_SHIP = 9; // cut to the ship
const T_PAN = 16.5; // the camera pans back to the island
const T_CARD = 22;

const LINES: [number, number, string, "crew" | "ship"][] = [
  [0.5, 5.3, "„Tady trosečníci z ostrova! Slyší nás někdo? Opakuji… slyší nás někdo?“", "crew"],
  [5.6, 8.8, "…šššš… …šššš…", "ship"],
  [9.2, 12.8, "„Tady záchranná loď Aurora. Slyšíme vás a vidíme vaši pozici!“", "ship"],
  [13, 16.4, "„Přes útesy k vám nepřiplujeme. Čekáme za mělčinou, naproti laguně.“", "ship"],
  [16.7, 21.8, "„Postavte vor a připlujte k nám. Čekáme na vás!“", "ship"],
];

const ss = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export interface ShipCallOptions {
  stage: Stage;
  world: World;
  host: HTMLElement;
  onDone(): void;
  /** Start this many seconds in (previews). */
  startAt?: number;
}

export class ShipCall implements StageView {
  readonly scene: Scene;
  readonly camera: CameraSpec = { position: [0, 40, 60], target: [0, 0, 0], fov: 50, orbit: false };
  private t = 0;
  private done = false;
  private cardShown = false;
  private line = -1;
  private waves = new Group();
  private summit: Vector3;
  private shipAt: Vector3;
  private shipYaw: number;
  /** Where the ship sails in from (it comes into its anchorage during the call). */
  private shipFrom: Vector3;
  private lagoon: Vector3;
  private ui = {
    root: h("div", { class: "intro" }),
    sub: h("p", { class: "intro-sub" }),
    card: h("div", { class: "intro-card hidden" }),
    skip: h("button", { class: "intro-skip", text: "Přeskočit ▸", attrs: { type: "button" } }),
  };

  constructor(private o: ShipCallOptions) {
    const w = o.world;
    this.scene = w.scene;
    this.summit = w.summitPos();
    const pose = w.shipPose();
    this.shipAt = pose.pos.clone();
    this.shipYaw = pose.yaw;
    const fwd = new Vector3(Math.cos(pose.yaw), 0, -Math.sin(pose.yaw));
    this.shipFrom = this.shipAt.clone().addScaledVector(fwd, -26);
    const vor = w.site("vor");
    this.lagoon = vor ? vor.pos.clone().setY(1) : new Vector3(20, 1, -25);

    w.setRadio("done");
    w.setCinematic(true);
    w.rescueShip().root.visible = true;
    // radio waves: rings that grow from the mast top
    for (let i = 0; i < 6; i++) {
      const ring = new Mesh(new TorusGeometry(1, 0.06, 6, 48), new MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0, depthWrite: false }));
      this.waves.add(ring);
    }
    this.waves.position.copy(this.summit).add(new Vector3(0, 6.2, 1.2));
    this.scene.add(this.waves);

    const ui = this.ui;
    ui.skip.addEventListener("click", () => this.showCard());
    ui.root.append(h("div", { class: "intro-bar intro-bar-top" }), h("div", { class: "intro-bar intro-bar-bottom" }, ui.sub), ui.skip, ui.card);
    o.host.append(ui.root);
    o.stage.show(this);
    this.t = o.startAt ?? 0;
    this.update(0, 0);
  }

  dispose(): void {
    if (this.done) return;
    this.done = true;
    this.scene.remove(this.waves);
    disposeTree(this.waves);
    this.ui.root.remove();
    const w = this.o.world;
    w.rescueShip().root.position.copy(this.shipAt);
    w.setCinematic(false);
    w.setRadio("done");
    if (this.o.stage.current === this) w.start();
  }

  private finish(): void {
    if (this.done) return;
    this.dispose();
    this.o.onDone();
  }

  private showCard(): void {
    if (this.cardShown) return;
    this.cardShown = true;
    this.t = Math.max(this.t, T_CARD);
    const ui = this.ui;
    ui.skip.remove();
    ui.sub.textContent = "";
    ui.card.replaceChildren(
      h("h2", { text: "📡 Spojení navázáno!" }),
      h("p", { text: "Záchranná loď Aurora čeká za mělčinou naproti laguně. Přes útesy k vám nepřipluje – musíte za ní." }),
      h("p", { class: "intro-card-story", text: "Postavte vor (stanoviště 5) a vyplujte k lodi." }),
      h("button", { class: "btn btn-primary", text: "Pokračovat ▸", attrs: { type: "button" }, on: { click: () => this.finish() } }),
    );
    ui.card.classList.remove("hidden");
  }

  /** Behind the raft's beach, looking out at the ship (k: slow push towards the sea). */
  private beachCam(k: number): Vector3 {
    const ship = this.shipAt;
    const away = this.lagoon.clone().sub(ship).setY(0).normalize();
    return this.lagoon.clone().addScaledVector(away, 12 - 4 * k).add(new Vector3(0, 7 - 2 * k, 0));
  }

  private beachLook(): Vector3 {
    return this.shipAt.clone().lerp(this.lagoon, 0.3).add(new Vector3(0, 2.5, 0));
  }

  update(dt: number, time: number): void {
    if (this.done) return;
    this.t += dt;
    const t = this.t;
    const w = this.o.world;
    const ship = w.rescueShip();
    // the ship glides into its anchorage while answering
    const k = ss(T_SHIP - 2, T_PAN + 2, t);
    ship.root.position.copy(this.shipFrom).lerp(this.shipAt, k);
    ship.root.rotation.y = this.shipYaw;

    // radio waves: each ring grows and fades, the train moves from the summit towards the ship
    const toShip = this.shipAt.clone().sub(this.waves.position);
    this.waves.children.forEach((r, i) => {
      const ph = (t * 0.55 + i / this.waves.children.length) % 1;
      const ring = r as Mesh;
      const out = ss(T_WAVES - 1, T_SHIP, t);
      ring.position.copy(toShip).multiplyScalar(ph * out * 0.9);
      ring.rotation.set(Math.PI / 2, 0, 0);
      ring.scale.setScalar(1 + ph * (6 + 30 * out));
      (ring.material as MeshBasicMaterial).opacity = 0.75 * (1 - ph) * Math.min(1, t / 1.2) * (1 - ss(T_SHIP - 0.5, T_SHIP + 1, t));
    });

    // camera
    let cam: Vector3;
    let look: Vector3;
    const S = this.summit;
    const side = new Vector3(-toShip.z, 0, toShip.x).normalize();
    const dirShip = toShip.clone().setY(0).normalize();
    if (t < T_WAVES) {
      // around the summit: the mast and the first waves
      const a = 0.6 + t * 0.12;
      cam = S.clone().add(new Vector3(Math.cos(a) * 15, 4 + t * 0.5, Math.sin(a) * 15));
      look = S.clone().add(new Vector3(0, 3, 1.2));
    } else if (t < T_SHIP) {
      // behind the summit, the waves roll out over the island and the sea
      const kk = ss(T_WAVES, T_SHIP, t);
      cam = S.clone().addScaledVector(dirShip, -8 - 6 * kk).add(new Vector3(0, 12 + 8 * kk, 0)).addScaledVector(side, 4);
      look = S.clone().addScaledVector(dirShip, 20 + 40 * kk);
    } else if (t < T_PAN) {
      // the ship: low over the waves, slowly circling
      const p = ship.root.position;
      const a = this.shipYaw + 2.2 + (t - T_SHIP) * 0.06;
      cam = p.clone().add(new Vector3(Math.cos(a) * 26, 5.5, -Math.sin(a) * 26));
      look = p.clone().add(new Vector3(0, 4, 0));
    } else {
      // from the ship over the shallows back to the lagoon where the raft will be built: the island beach in front,
      // the ship waiting out at sea
      const kk = ss(T_PAN, T_CARD - 0.5, t);
      const p = ship.root.position;
      const a = this.shipYaw + 2.2 + (T_PAN - T_SHIP) * 0.06;
      const fromCam = p.clone().add(new Vector3(Math.cos(a) * 26, 5.5, -Math.sin(a) * 26));
      cam = fromCam.lerp(this.beachCam(0), kk);
      look = p.clone().add(new Vector3(0, 4, 0)).lerp(this.beachLook(), kk);
    }
    if (t >= T_CARD) {
      cam = this.beachCam(ss(T_CARD, T_CARD + 8, t));
      look = this.beachLook();
    }
    const c = this.o.stage.camera;
    c.position.copy(cam);
    c.lookAt(look);
    this.o.stage.controls.target.copy(look);
    w.scenery(time, look, c.position.clone());

    // subtitles and the card
    if (!this.cardShown) {
      const li = LINES.findIndex(([a, b]) => t >= a && t < b);
      if (li !== this.line) {
        this.line = li;
        const sub = this.ui.sub;
        sub.classList.remove("show");
        sub.classList.toggle("intro-sub-ship", li >= 0 && LINES[li][3] === "ship");
        if (li >= 0) {
          sub.textContent = LINES[li][2];
          void sub.offsetWidth;
          sub.classList.add("show");
        }
      }
      if (t >= T_CARD) this.showCard();
    }
  }
}
