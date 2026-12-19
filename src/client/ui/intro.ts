// Intro cinematic (about 30 s), played once when the teacher starts the game: the expedition plane flies over the
// open sea, an engine fails, the plane drops into a storm front, clears it, sees the island and crash-lands on the
// beach, sliding to where the wreck lies (hydraulika site). Subtitles tell the story; a final card with "Pokračovat"
// hands over to the walking game. "Přeskočit" jumps straight to the card. Borrows the World's island scene.
import {
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshLambertMaterial,
  type Scene,
  Vector3,
  type Object3D,
} from "three";
import { clamp } from "../../shared/format";
import { PAL, at, ball, box, crate, cyl, disposeTree, mat, ownMat } from "../render/kit";
import type { CameraSpec, Stage, StageView } from "../render/stage";
import type { World } from "../render/world";
import { h } from "./dom";

// ----- story -----

const LINES: [number, number, string][] = [
  [0.6, 6, "Skupina mladých dobrodruhů letí malým expedičním letadlem nad otevřeným mořem."],
  [6.2, 11, "Najednou se ozve podivné zachrastění v motoru, rozbliká se varovná kontrolka a letadlo se propadne do husté bouřkové fronty."],
  [
    11.2,
    20.2,
    "Vichr rve křídly, na palubě to hází a piloti se snaží letadlo alespoň částečně vyrovnat směrem k malé zelené skvrně na radaru – neobydlenému tropickému ostrovu.",
  ],
  [20.4, 28.6, "Letadlo dosedne tvrdě na okraj písečné pláže a uvízne kousek od džungle."],
];
const FINALE =
  "Nikomu se nic vážného nestalo, ale posádka je odříznutá od světa. Mají jen jednu šanci, jak se dostat zpět do civilizace: " +
  "získat zpět důležité vybavení z vraku, překonat nástrahy ostrova a postavit plavidlo, kterým se dostanou k záchranné lodi na obzoru.";

// ----- timeline [s] -----

const T_ENGINE = 6; // the engine starts to rattle
const T_STORM = 11; // into the storm front
const T_CLEAR = 20; // out of the storm, the island ahead
const T_BEACH = 22.5; // cut to the camera on the beach
const T_TOUCH = 25; // touchdown on the edge of the beach
const SLIDE = 3; // sliding up the beach to a stop
const T_STOP = T_TOUCH + SLIDE;
const T_CARD = T_STOP + 1.2;

/** Speed when touching down (m/s); the slide decelerates evenly to the wreck's place. */
const V = 16.5;
const DECEL = V / SLIDE;
const S_TOUCH = -(V * SLIDE) / 2;
/** Track speed until the storm clears (m/s): slower than real, so the flight stays over the world's sea (±210 m);
 *  the camera flies along, the waves below give the motion. Then it speeds up evenly to V at the touchdown. */
const V_CRUISE = 6;
const ACC = (V - V_CRUISE) / (T_TOUCH - T_CLEAR);
const S_CLEAR = S_TOUCH - V_CRUISE * (T_TOUCH - T_CLEAR) - 0.5 * ACC * (T_TOUCH - T_CLEAR) ** 2;
const LIGHTNING = [12.6, 15.1, 17.3, 18.7];

const STORM_SKY = new Color(0x3a444e);
/** Left engine (on the camera side) fails; local coordinates: nose +x, up +y. */
const ENGINE_Z = 2.8;

const ss = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};

/** Distance along the track: negative = behind the wreck (over the sea), 0 = where the wreck lies. */
function along(t: number): number {
  if (t < T_CLEAR) return S_CLEAR - V_CRUISE * (T_CLEAR - t);
  if (t < T_TOUCH) {
    const k = t - T_CLEAR;
    return S_CLEAR + V_CRUISE * k + 0.5 * ACC * k * k;
  }
  const k = Math.min(t - T_TOUCH, SLIDE);
  return S_TOUCH + V * k - 0.5 * DECEL * k * k;
}

/** Height of the fuselage centre above its resting height. */
function altitude(t: number): number {
  if (t < T_ENGINE) return 20 + 0.5 * Math.sin(0.8 * t);
  if (t < T_STORM) return 20 + 0.5 * Math.sin(0.8 * t) - 2 * ss(T_ENGINE, T_STORM, t) + 0.2 * Math.sin(9 * t);
  if (t < T_CLEAR) {
    const base = 18 - 4 * ss(T_STORM, T_CLEAR, t);
    return base + 1.3 * Math.sin(3.1 * t) + 0.6 * Math.sin(8.3 * t);
  }
  if (t < T_TOUCH) {
    const k = (t - T_CLEAR) / (T_TOUCH - T_CLEAR);
    const turb = (1.3 * Math.sin(3.1 * t) + 0.6 * Math.sin(8.3 * t)) * (1 - ss(T_CLEAR, T_CLEAR + 1.5, t));
    return 14 * Math.pow(1 - k, 1.7) + turb;
  }
  const b = t - T_TOUCH;
  return b < 0.55 ? 0.9 * Math.sin((Math.PI * b) / 0.55) : 0; // one hard bounce
}

/** Weaving to the side in the storm. */
function lateral(t: number): number {
  const env = ss(T_STORM, T_STORM + 2, t) * (1 - ss(T_CLEAR, T_CLEAR + 3, t));
  return env * (6 * Math.sin(0.7 * (t - T_STORM)) + 1.2 * Math.sin(2.3 * t));
}

/** 0..1, how much of the storm is around. */
const stormAt = (t: number) => ss(T_STORM - 1, T_STORM + 1.5, t) * (1 - ss(T_CLEAR - 0.5, T_CLEAR + 2.5, t));

const flashAt = (t: number) => {
  let f = 0;
  for (const ti of LIGHTNING) {
    if (t >= ti) f = Math.max(f, Math.exp(-(t - ti) * 9));
    if (t >= ti + 0.14) f = Math.max(f, 0.8 * Math.exp(-(t - ti - 0.14) * 11));
  }
  return f;
};

// ----- plane -----

interface PlaneParts {
  root: Group;
  tail: Group;
  propL: Group;
  propR: Group;
  warn: MeshLambertMaterial;
}

function propeller(): Group {
  const p = new Group();
  for (let k = 0; k < 3; k++) {
    const blade = box(0.05, 1.5, 0.16, 0x2b2f35);
    blade.position.y = 0.75;
    const arm = new Group();
    arm.rotation.x = (k * 2 * Math.PI) / 3;
    arm.add(blade);
    p.add(arm);
  }
  p.add(at(ball(0.16, 0x9aa0a8), 0, 0, 0));
  return p;
}

/** The expedition plane at the wreck's scale: fuselage r = 1,1 m, 8 m long, nose +x, high wing, two engines. */
function buildPlane(): PlaneParts {
  const hull = 0xe0e3e6;
  const root = new Group();
  const fus = cyl(1.1, 8, hull, 14);
  fus.rotation.z = Math.PI / 2;
  root.add(fus);
  const nose = cyl(1.1, 1.6, 0xd9dbe0, 14, 0.08);
  nose.rotation.z = -Math.PI / 2;
  root.add(at(nose, 4.8, 0, 0));
  const shield = box(0.5, 0.36, 1.4, 0x26334d);
  shield.rotation.z = -0.55;
  root.add(at(shield, 4.25, 0.62, 0));
  const winTilt = Math.asin(0.45 / 1.1);
  for (const side of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const w = box(0.28, 0.25, 0.03, 0x26334d);
      w.rotation.x = side * -winTilt;
      w.position.set(-2.6 + 0.8 * k, 1.115 * Math.sin(winTilt), side * 1.115 * Math.cos(winTilt));
      root.add(w);
    }
  for (const side of [-1, 1]) {
    const band = box(7.9, 0.08, 0.04, 0x2a5d9e);
    band.position.set(0, 0.15, side * 1.1);
    root.add(band);
  }
  // high wing with two engines
  root.add(at(box(2.0, 0.16, 13, 0xb3b8bf), 0.5, 1.05, 0));
  const props: Group[] = [];
  for (const z of [-ENGINE_Z, ENGINE_Z]) {
    const nac = cyl(0.38, 2.2, 0x9aa0a8, 10, 0.3);
    nac.rotation.z = -Math.PI / 2;
    root.add(at(nac, 1.3, 0.75, z));
    const p = propeller();
    p.position.set(2.5, 0.75, z);
    root.add(p);
    props.push(p);
  }
  // skids under the belly
  for (const z of [-0.8, 0.8]) root.add(at(box(2.4, 0.12, 0.12, 0x555a60), 0.4, -1.15, z));
  // red warning light on the roof
  const warn = ownMat(0x661010, { emissive: 0xff2a1a, emissiveIntensity: 0 });
  root.add(at(new Mesh(ball(0.14, 0x661010).geometry, warn), 3.3, 1.12, 0));
  // tail section: breaks off at the touchdown (the wreck has a torn rear end)
  const tail = new Group();
  tail.position.set(-4, 0, 0);
  const cone = cyl(1.1, 3.2, hull, 14, 0.3);
  cone.rotation.z = Math.PI / 2;
  tail.add(at(cone, -1.6, 0.2, 0));
  const fin = box(1.7, 2.3, 0.12, hull);
  fin.rotation.z = -0.35;
  tail.add(at(fin, -2.6, 1.6, 0));
  tail.add(at(box(0.9, 0.5, 0.14, 0x2a5d9e), -2.9, 2.2, 0));
  tail.add(at(box(1.3, 0.1, 4.6, 0xb3b8bf), -2.7, 0.55, 0));
  root.add(tail);
  return { root, tail, propL: props[1], propR: props[0], warn };
}

// ----- particles -----

interface Particle {
  o: Mesh;
  age: number;
  life: number;
  vel: Vector3;
  grow: number;
  gravity: number;
}

export interface IntroOptions {
  stage: Stage;
  world: World;
  /** Where the overlay (subtitles, card) goes. */
  host: HTMLElement;
  /** The student clicked "Pokračovat"; the walking game is back on the stage. */
  onDone(): void;
}

export class Intro implements StageView {
  readonly scene: Scene;
  readonly camera: CameraSpec = { position: [0, 50, 80], target: [0, 0, 0], fov: 50, orbit: false };
  private t = 0;
  private done = false;
  private cardShown = false;
  private skipped = false;
  private plane: PlaneParts;
  private fx = new Group();
  private puffs: Particle[] = [];
  private sand: Particle[] = [];
  private puffClock = 0;
  private rain: LineSegments;
  private tailFree: { vel: Vector3; spin: Vector3; resting: boolean } | null = null;
  /** The emergency crate thrown out of the torn cargo hold towards the ravine (stanoviště 4), then out of sight. */
  private crate: { g: Group; vel: Vector3; spin: Vector3; age: number } | null = null;
  private propSpin = { L: 0, R: 0 };
  // track frame: wreck position W, nose direction u, side v (the hydraulika station's front), up
  private W: Vector3;
  private u: Vector3;
  private v: Vector3;
  private yaw: number;
  // environment to restore
  private env: { bg: Color; fog: Fog | null; fogColor: Color; near: number; far: number; lights: [HemisphereLight | DirectionalLight, number][] };
  private ui = {
    root: h("div", { class: "intro" }),
    sub: h("p", { class: "intro-sub" }),
    flash: h("div", { class: "intro-flash" }),
    warn: h("div", { class: "intro-warn", text: "⚠ PORUCHA MOTORU" }),
    radar: h("div", { class: "intro-radar" }, h("div", { class: "intro-sweep" }), h("div", { class: "intro-blip" }), h("span", { text: "RADAR" })),
    card: h("div", { class: "intro-card" }),
    skip: h("button", { class: "intro-skip", text: "Přeskočit ▸", attrs: { type: "button" } }),
  };
  private line = -1;
  private camPos = new Vector3();
  private camLook = new Vector3();

  constructor(private o: IntroOptions) {
    const world = o.world;
    this.scene = world.scene;
    const pose = world.wreckPose() ?? { pos: new Vector3(-6, 1.2, 27), yaw: 2.9 };
    this.W = pose.pos.clone();
    this.yaw = pose.yaw;
    this.u = new Vector3(Math.cos(pose.yaw), 0, -Math.sin(pose.yaw));
    this.v = new Vector3(Math.sin(pose.yaw), 0, Math.cos(pose.yaw));

    const sc = this.scene;
    const fog = sc.fog instanceof Fog ? sc.fog : null;
    const lights: [HemisphereLight | DirectionalLight, number][] = [];
    sc.traverse((x: Object3D) => {
      if (x instanceof HemisphereLight || x instanceof DirectionalLight) lights.push([x, x.intensity]);
    });
    this.env = {
      bg: (sc.background instanceof Color ? sc.background : new Color(0x9fd4f5)).clone(),
      fog,
      fogColor: fog ? fog.color.clone() : new Color(),
      near: fog?.near ?? 70,
      far: fog?.far ?? 200,
      lights,
    };

    this.plane = buildPlane();
    sc.add(this.plane.root, this.fx);

    // rain: short slanted streaks in a box around the camera
    const N = 1400;
    const pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 60;
      const y = (Math.random() - 0.5) * 40;
      const z = (Math.random() - 0.5) * 60;
      pos.set([x, y, z, x + 0.25, y - 1.3, z + 0.1], i * 6);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    this.rain = new LineSegments(g, new LineBasicMaterial({ color: 0xc4d0dc, transparent: true, opacity: 0, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    sc.add(this.rain);

    const ui = this.ui;
    ui.skip.addEventListener("click", () => this.skip());
    ui.card.classList.add("hidden");
    ui.root.append(
      h("div", { class: "intro-bar intro-bar-top" }),
      h("div", { class: "intro-bar intro-bar-bottom" }, ui.sub),
      ui.flash,
      ui.warn,
      ui.radar,
      ui.skip,
      ui.card,
    );
    o.host.append(ui.root);

    world.setCinematic(true);
    o.stage.show(this);
    this.update(0, 0);
  }

  /** Remove the plane and the overlay and give the stage back to the walking game. */
  dispose(): void {
    if (this.done) return;
    this.done = true;
    this.restoreEnv();
    this.scene.remove(this.plane.root, this.fx, this.rain);
    if (this.crate) {
      this.scene.remove(this.crate.g);
      disposeTree(this.crate.g);
    }
    if (this.plane.tail.parent) this.plane.tail.parent.remove(this.plane.tail);
    disposeTree(this.plane.root);
    disposeTree(this.plane.tail);
    disposeTree(this.fx);
    disposeTree(this.rain);
    this.ui.root.remove();
    this.o.world.setCinematic(false);
    if (this.o.stage.current === this) this.o.world.start();
  }

  private finish(): void {
    if (this.done) return;
    this.dispose();
    this.o.onDone();
  }

  private skip(): void {
    this.skipped = true;
    this.t = Math.max(this.t, T_CARD);
    // the tail would still be in the air: put it down behind the wreck right away
    this.breakTail();
    this.tailFree!.resting = true;
    if (this.crate) this.crate.g.visible = false;
    const tl = this.plane.tail;
    tl.position.copy(this.track(-11, 0)).setY(this.o.world.terrain.height(tl.position.x, tl.position.z) + 0.5);
    tl.rotation.set(0.3, this.yaw + 2.4, 1.4);
    this.showCard();
  }

  private showCard(): void {
    if (this.cardShown) return;
    this.cardShown = true;
    const ui = this.ui;
    ui.skip.remove();
    ui.sub.textContent = "";
    ui.card.replaceChildren(
      h("h2", { text: "Trosečníci mechaniky" }),
      ...(this.skipped ? LINES.map(([, , txt]) => h("p", { class: "intro-card-story", text: txt })) : []),
      h("p", { text: FINALE }),
      h("button", { class: "btn btn-primary", text: "Pokračovat ▸", attrs: { type: "button" }, on: { click: () => this.finish() } }),
    );
    ui.card.classList.remove("hidden");
  }

  // ----- frame -----

  /** A point on the track: `s` metres along the nose direction from the wreck, `lat` to the side, `y` above. */
  private track(s: number, lat: number, y = 0): Vector3 {
    return this.W.clone().addScaledVector(this.u, s).addScaledVector(this.v, lat).setY(this.W.y + y);
  }

  update(dt: number, time: number): void {
    if (this.done) return;
    this.t += dt;
    const t = this.t;
    const p = this.plane;

    // --- plane pose ---
    const s = along(t);
    const P = this.track(s, lateral(t), altitude(t));
    p.root.position.copy(P);
    const d = 0.05;
    const ds = Math.max(0.01, along(t + d) - s);
    let pitch = t < T_TOUCH ? clamp(Math.atan2(altitude(t + d) - altitude(t), ds), -0.4, 0.3) : 0;
    let roll = 0;
    let yawOff = t < T_TOUCH ? -Math.atan2(lateral(t + d) - lateral(t), ds) : 0;
    const storm = stormAt(t);
    const engine = ss(T_ENGINE, T_ENGINE + 1.5, t) * (1 - ss(T_CLEAR, T_TOUCH, t));
    roll += engine * (0.12 + 0.05 * Math.sin(13 * t));
    roll += storm * (0.45 * Math.sin(1.3 * t) + 0.12 * Math.sin(4.7 * t));
    pitch += storm * 0.06 * Math.sin(6.1 * t) + engine * 0.02 * Math.sin(17 * t);
    if (t >= T_TOUCH) {
      const b = t - T_TOUCH;
      const decay = Math.max(0, 1 - b / SLIDE);
      yawOff = 0.22 * Math.sin(b * 2.2) * decay; // skids sideways and stops straight on the wreck's heading
      roll = 0.08 * Math.sin(b * 7) * decay;
      pitch = b < 0.55 ? -0.12 * Math.sin((Math.PI * b) / 0.55) : 0;
    }
    p.root.rotation.set(roll, this.yaw + yawOff, pitch, "YZX");
    p.root.updateMatrixWorld();

    // --- engines ---
    const failL = ss(T_ENGINE + 1, T_ENGINE + 3.5, t);
    const stopAll = ss(T_TOUCH, T_TOUCH + 1.2, t);
    this.propSpin.L += dt * 55 * (1 - failL) * (1 - stopAll);
    this.propSpin.R += dt * 55 * (1 - stopAll);
    p.propL.rotation.x = this.propSpin.L;
    p.propR.rotation.x = this.propSpin.R;
    const blink = t > T_ENGINE + 0.6 && t < T_STOP + 2 && Math.sin(t * 9) > 0;
    p.warn.emissiveIntensity = blink ? 2.2 : 0;

    // --- smoke from the failing engine, sand from the slide ---
    if (t > T_ENGINE + 0.5 && t < T_STOP + 1.5) {
      this.puffClock += dt;
      while (this.puffClock > 0.05) {
        this.puffClock -= 0.05;
        const src = p.root.localToWorld(new Vector3(1.6, 0.9, ENGINE_Z));
        this.spawn(this.puffs, src, ownMat(storm > 0.3 ? 0x2f3133 : 0x55585c, { opacity: 0.6 }), 0.22, 1.6, new Vector3(0, 0.8, 0), 1.8, 0);
      }
    }
    if (t >= T_TOUCH && t < T_STOP - 0.2) {
      const k = 1 - (t - T_TOUCH) / SLIDE;
      for (let i = 0; i < 5; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const src = p.root.localToWorld(new Vector3(-3 + Math.random() * 6, -1, side * 1.1));
        const vel = this.v
          .clone()
          .multiplyScalar(side * (2 + Math.random() * 4) * k)
          .addScaledVector(this.u, (2 + Math.random() * 4) * k)
          .setY(2 + Math.random() * 4 * k);
        this.spawn(this.sand, src, mat(0xe8d39a), 0.12, 1.1, vel, 0.6, 9.8);
      }
    }
    this.stepParticles(this.puffs, dt);
    this.stepParticles(this.sand, dt);

    // --- the tail breaks off at the touchdown ---
    if (t >= T_TOUCH + 0.12) this.breakTail();
    this.stepTail(dt);

    // --- storm: sky, fog, lights, rain, lightning ---
    const flash = flashAt(t) * (storm > 0.3 ? 1 : 0);
    this.applyEnv(storm, flash, 1 - ss(T_CLEAR - 1, T_CLEAR + 2, t));
    this.ui.flash.style.opacity = String(0.75 * flash);
    this.ui.warn.classList.toggle("on", t > T_ENGINE + 0.6 && t < T_CLEAR + 1 && Math.sin(t * 9) > 0);
    this.ui.radar.classList.toggle("on", t > T_STORM + 2 && t < T_BEACH);

    // --- camera ---
    const shake = new Vector3(Math.sin(t * 31), Math.sin(t * 27 + 1), Math.sin(t * 23 + 2)).multiplyScalar(
      0.12 * engine + 0.35 * storm + (t > T_TOUCH ? 0.45 * Math.max(0, 1 - (t - T_TOUCH) / 1.2) : 0),
    );
    let cam: Vector3;
    let look: Vector3;
    const U = this.u;
    const Vv = this.v;
    const up = new Vector3(0, 1, 0);
    if (t < T_ENGINE) {
      // wide shot drifting from behind to the side
      const k = t / T_ENGINE;
      cam = P.clone().addScaledVector(U, -24 + 14 * k).addScaledVector(Vv, 13 + 4 * k).addScaledVector(up, 9 - 4 * k);
      look = P.clone().addScaledVector(U, 4).addScaledVector(up, -5 + 2 * k);
    } else if (t < T_STORM) {
      // close on the failing engine
      cam = P.clone().addScaledVector(U, -3.5).addScaledVector(Vv, 10).addScaledVector(up, 2.6);
      look = P.clone().addScaledVector(Vv, 2.2).addScaledVector(U, 0.8);
    } else if (t < T_BEACH) {
      // chasing the plane through the storm, then the island appears ahead
      const sideK = 1 - ss(T_CLEAR - 1, T_CLEAR + 1, t);
      cam = this.track(s - 20, lateral(t) * 0.6 + 4 * sideK, altitude(t) + 5 + 2 * (1 - sideK));
      look = this.track(s + 12 + 40 * (1 - sideK), 0, altitude(t) - 4 * (1 - sideK));
    } else {
      // on the beach: the plane comes in from the sea and slides to a stop
      cam = this.track(9, 16, 4.5);
      const end = this.track(-2, 0, 0.5);
      look = P.clone().lerp(end, ss(T_STOP - 1.5, T_STOP + 0.5, t));
    }
    if (t >= T_CARD) {
      // the card is up: a slow push towards the wreck
      const k = ss(T_CARD, T_CARD + 6, t);
      cam = this.track(9 - 3 * k, 16 - 4 * k, 4.5 - 1 * k);
      look = this.track(-2, 0, 0.5);
    }
    this.camPos.copy(cam).add(shake);
    this.camLook.copy(look);
    const c = this.o.stage.camera;
    c.position.copy(this.camPos);
    c.lookAt(this.camLook);
    this.o.stage.controls.target.copy(this.camLook);
    this.o.world.scenery(time, P.distanceTo(this.W) < 60 ? P : this.camLook, c.position.clone().lerp(new Vector3(), 0.4));
    // the rain box follows the camera
    this.rain.position.copy(c.position);
    const rp = this.rain.geometry.getAttribute("position");
    if (this.rain.visible) {
      const arr = rp.array as Float32Array;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= dt * 38;
        arr[i + 4] -= dt * 38;
        if (arr[i + 4] < -20) {
          arr[i + 1] += 40;
          arr[i + 4] += 40;
        }
      }
      rp.needsUpdate = true;
    }

    // --- subtitles and the card ---
    if (!this.cardShown) {
      const li = LINES.findIndex(([a, b]) => t >= a && t < b);
      if (li !== this.line) {
        this.line = li;
        const sub = this.ui.sub;
        sub.classList.remove("show");
        if (li >= 0) {
          sub.textContent = LINES[li][2];
          void sub.offsetWidth; // restart the fade-in
          sub.classList.add("show");
        }
      }
      if (t >= T_CARD) this.showCard();
    }
  }

  /** `haze` 0..1: sea haze before the storm clears, so the island stays out of sight until then. */
  private applyEnv(storm: number, flash: number, haze: number): void {
    const sc = this.scene;
    const e = this.env;
    const sky = e.bg.clone().lerp(STORM_SKY, storm).lerp(new Color(0xdfe8f2), flash * 0.5);
    if (sc.background instanceof Color) sc.background.copy(sky);
    if (e.fog) {
      e.fog.color.copy(sky);
      const near = e.near + (35 - e.near) * haze;
      const far = e.far + (120 - e.far) * haze;
      e.fog.near = near + (6 - near) * storm;
      e.fog.far = far + (80 - far) * storm;
    }
    for (const [l, base] of e.lights) {
      const dim = l instanceof HemisphereLight ? 0.6 : 0.8;
      l.intensity = base * (1 - dim * storm) + base * 1.4 * flash;
    }
    this.rain.visible = storm > 0.02;
    (this.rain.material as LineBasicMaterial).opacity = 0.55 * storm;
  }

  private restoreEnv(): void {
    const sc = this.scene;
    const e = this.env;
    if (sc.background instanceof Color) sc.background.copy(e.bg);
    if (e.fog) {
      e.fog.color.copy(e.fogColor);
      e.fog.near = e.near;
      e.fog.far = e.far;
    }
    for (const [l, base] of e.lights) l.intensity = base;
  }

  private spawn(pool: Particle[], at0: Vector3, m: MeshLambertMaterial, size: number, life: number, vel: Vector3, grow: number, gravity: number): void {
    if (pool.length > 160) {
      const old = pool.shift()!;
      this.fx.remove(old.o);
      old.o.geometry.dispose();
      if (old.o.material !== m && (old.o.material as MeshLambertMaterial).transparent) (old.o.material as MeshLambertMaterial).dispose();
    }
    const o = new Mesh(ball(size, 0xffffff, 0).geometry, m);
    o.position.copy(at0);
    o.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.fx.add(o);
    pool.push({ o, age: 0, life, vel: vel.clone(), grow, gravity });
  }

  private stepParticles(pool: Particle[], dt: number): void {
    for (let i = pool.length - 1; i >= 0; i--) {
      const q = pool[i];
      q.age += dt;
      if (q.age >= q.life) {
        this.fx.remove(q.o);
        q.o.geometry.dispose();
        if ((q.o.material as MeshLambertMaterial).transparent) (q.o.material as MeshLambertMaterial).dispose();
        pool.splice(i, 1);
        continue;
      }
      q.vel.y -= q.gravity * dt;
      q.o.position.addScaledVector(q.vel, dt);
      const k = q.age / q.life;
      q.o.scale.setScalar(1 + q.grow * k);
      const m = q.o.material as MeshLambertMaterial;
      if (m.transparent) m.opacity = 0.6 * (1 - k);
    }
  }

  private breakTail(): void {
    if (this.tailFree) return;
    const tail = this.plane.tail;
    this.scene.attach(tail); // keep its world pose
    this.throwCrate(tail.getWorldPosition(new Vector3()).add(new Vector3(0, 1.2, 0)));
    this.tailFree = {
      vel: this.u.clone().multiplyScalar(V * 0.35).addScaledVector(this.v, -1.5).setY(4.5),
      spin: new Vector3(1.2, 2.6, -0.8),
      resting: false,
    };
  }

  /** Throw the emergency crate out of the torn rear, high and inland towards the kladky ravine. */
  private throwCrate(from: Vector3): void {
    const g = crate(1.4, 0.7, 0.9, 0xc8452f);
    g.add(at(box(0.42, 0.13, 0.02, PAL.white), 0, 0.35, 0.46), at(box(0.13, 0.42, 0.02, PAL.white), 0, 0.35, 0.461));
    g.position.copy(from);
    this.scene.add(g);
    const target = this.o.world.site("kladky")?.pos;
    const dir = target ? target.clone().sub(from).setY(0).normalize() : this.v.clone().negate();
    this.crate = { g, vel: dir.multiplyScalar(13).setY(11), spin: new Vector3(3.1, 1.7, -2.4), age: 0 };
  }

  private stepCrate(dt: number): void {
    const c = this.crate;
    if (!c || !c.g.visible) return;
    c.age += dt;
    c.vel.y -= 9.8 * dt;
    c.g.position.addScaledVector(c.vel, dt);
    c.g.rotation.x += c.spin.x * dt;
    c.g.rotation.y += c.spin.y * dt;
    c.g.rotation.z += c.spin.z * dt;
    // gone over the hills (or into the ground far away): the crew will find it later
    if (c.age > 3.2 || c.g.position.y < this.o.world.terrain.height(c.g.position.x, c.g.position.z) - 1) c.g.visible = false;
  }

  private stepTail(dt: number): void {
    this.stepCrate(dt);
    const f = this.tailFree;
    if (!f || f.resting) return;
    const tail = this.plane.tail;
    f.vel.y -= 9.8 * dt;
    tail.position.addScaledVector(f.vel, dt);
    tail.rotation.x += f.spin.x * dt;
    tail.rotation.y += f.spin.y * dt;
    tail.rotation.z += f.spin.z * dt;
    const ground = this.o.world.terrain.height(tail.position.x, tail.position.z) + 0.5;
    if (tail.position.y < ground) {
      tail.position.y = ground;
      if (Math.abs(f.vel.y) > 2) {
        f.vel.y = -f.vel.y * 0.3;
        f.vel.x *= 0.5;
        f.vel.z *= 0.5;
        f.spin.multiplyScalar(0.4);
      } else {
        f.resting = true;
      }
    }
  }
}
