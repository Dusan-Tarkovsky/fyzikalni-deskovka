// The island world: one scene for the whole game. Terrain is shaped around each station's site (flat beach, a
// coastline for the ramp and the raft, a plateau cut by a ravine for the pulleys), the stations' own content sits
// on its site, the player walks with WASD / arrows, group members walk around too.
import {
  Color,
  Float32BufferAttribute,
  Raycaster,
  RingGeometry,
  Vector2,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  Vector3,
  type Object3D,
  type DirectionalLight,
  type Sprite,
} from "three";
import { clamp } from "../../shared/format";
import type { StationId } from "../../shared/stations/types";
import { PAL, at, box, bush, cyl, disposeTree, environment, label, mat, palm, person, rng, rock, rod, water, type Water } from "./kit";
import { buildShip, type Ship } from "./ship";
import type { CameraSpec, Stage, StageView } from "./stage";

// ---------- island shape ----------

const ISLAND_R = 40;
function islandRadius(th: number): number {
  return ISLAND_R + 4 * Math.sin(3 * th + 1) + 2.5 * Math.sin(5 * th + 2.2) + 2 * Math.cos(2 * th);
}

/** Natural terrain before the stations shape it. */
function naturalHeight(x: number, z: number): number {
  const th = Math.atan2(z, x);
  const d = Math.hypot(x, z) / islandRadius(th);
  let y: number;
  if (d > 1.14) y = -2.4;
  else if (d > 1) y = -2.4 * ((d - 1) / 0.14);
  else if (d > 0.86) y = 0.6 * ((1 - d) / 0.14);
  else y = 0.6 + 0.15 * Math.sin(x * 0.35) * Math.cos(z * 0.3);
  if (d < 1) {
    const inland = Math.min(1, (1 - d) / 0.25);
    y += inland * (10 * Math.exp(-((x + 14) ** 2 + (z + 22) ** 2) / 70) + 5 * Math.exp(-((x - 6) ** 2 + (z + 30) ** 2) / 40));
  }
  return y;
}

// ---------- station sites ----------

/**
 * Terrain under a station, in station-local coordinates (relative to the site's base height). Weight 1 inside
 * radius r1, fading to the natural island at r2.
 * - flat stations: sand at local y = 0;
 * - barely: beach at y = 0 down to the shoreline at x = −7.5, then the sea floor (sea on the −x side);
 * - vor: beach at y = 0 for x < −0.6, a bank down to −1.5 at x = 0.4, sea floor beyond (lagoon on the +x side);
 * - kladky: a ravine |x| < 1.4 (floor y = −0.3) running along z through the whole site between two hills: both
 *   rims at y = 2.7 (3 m above the floor, the lift h), the hills rising behind them to about 5.5.
 */
export interface SiteShape {
  r1: number;
  r2: number;
  /** Local height; default flat 0. */
  local?(lx: number, lz: number): number;
  /** Local height of a walkable surface the station builds over the terrain (e.g. the kladky rim caps), or null. */
  deck?(lx: number, lz: number): number | null;
  /** Ravine carve (kladky) applied after the plateau, with its own extent along z. */
  ravine?: { halfWidth: number; floor: number; halfLength: number; fade: number };
  sand: boolean;
  /** Circles (local x, z, radius) the player cannot walk into. */
  blockers: [number, number, number][];
  /** Distance from the site origin within which the player can open the station. */
  zone: number;
  /** Height of the sign above the base. */
  signY: number;
}

/** World sea level (the global water plane; waves reach about ±0.17 around it). */
export const SEA_LEVEL = 0.02;
/** Height of a dry beach above the sea at the coastal stations. */
export const BEACH_BERM = 0.35;

/** Kladky: local height of both ravine rims (3 m above the floor at −0.3). */
export const KLADKY_RIM = 2.7;

/** Kladky: the two hills, flat rims along the ravine (|x| < 5) and a rounded hill top behind each (crest at |x| ≈ 8.5). */
function kladkyHills(lx: number, lz: number): number {
  const ax = Math.abs(lx);
  const rise = smooth((ax - 4.8) / 3.4) * Math.exp(-(lz * lz) / 45);
  return KLADKY_RIM + 2.9 * rise;
}

export const SITE_SHAPES: Record<StationId, SiteShape> = {
  paka: { r1: 8, r2: 12, sand: true, blockers: [[0, 0.2, 1.3], [-1.5, 0.75, 0.9]], zone: 7, signY: 4 },
  hydraulika: {
    r1: 9,
    r2: 13,
    sand: true,
    blockers: [[-3, -3.2, 1.4], [-0.6, -3.2, 1.4], [1.8, -3.2, 1.4], [4.2, -3.2, 1.3], [1.1, 0, 1.4], [-1.6, 0, 0.6]],
    zone: 8,
    signY: 4.5,
  },
  barely: {
    r1: 11,
    r2: 15,
    sand: true,
    local: (lx) => (lx >= -7.5 ? 0 : lx > -10 ? (-2.4 * (-7.5 - lx)) / 2.5 : -2.4),
    blockers: [[1.3, 0, 1.7], [3.8, 0, 1.7]],
    zone: 9,
    signY: 4.5,
  },
  pristresek: { r1: 6, r2: 10, sand: true, blockers: [[0, 0, 1.9]], zone: 6.5, signY: 4.5 },
  stavba: { r1: 6, r2: 10, sand: true, blockers: [[0, 0, 1.9]], zone: 6.5, signY: 4.5 },
  kladky: {
    r1: 10,
    r2: 15,
    sand: false,
    // A ravine between two hills: flat rims 3 m above the ravine floor (the lift h = 3 m), each hill rising behind.
    local: kladkyHills,
    // Carved 2.0 wide so the 0.6 m terrain cells put the wall slope outside |x| 1.4; the station's rock walls
    // (|x| 1.4…2.7) hide that slope near the apparatus. The floor stays above the sea (the ravine opens to it).
    ravine: { halfWidth: 2.0, floor: -0.3, halfLength: 15, fade: 4 },
    // The station's rock-wall caps (|x| 1.4…2.7, |z| ≤ 8) are walkable up to their visible edge, keeping a body width off
    // it; without this the carve (|x| < 2.0) stopped the player in the middle of the caps.
    deck: (lx, lz) => (Math.abs(lx) >= 1.65 && Math.abs(lx) < 2.05 && Math.abs(lz) <= 8 ? KLADKY_RIM : null),
    blockers: [[-3.8, -1.3, 0.35], [-3.8, 1.3, 0.35], [4.5, -0.2, 1.3]],
    zone: 9,
    signY: 7.5,
  },
  vor: {
    r1: 10,
    r2: 14,
    sand: true,
    // Base = sea level (the raft's waterline is local y = 0); the beach is a dry berm at BEACH_BERM.
    local: (lx) =>
      lx < -0.6 ? BEACH_BERM : lx < 0.4 ? BEACH_BERM - (1.5 + BEACH_BERM) * (lx + 0.6) : Math.max(-2.4, -1.5 - (lx - 0.4) * 0.1),
    blockers: [[-2.3, 0, 1.3], [-3.1, 2.2, 1.5]],
    zone: 8,
    signY: 4,
  },
};

export interface Site {
  id: StationId;
  /** Index on the route (0..4). */
  index: number;
  /** World position of the station's local origin. */
  pos: Vector3;
  yaw: number;
  shape: SiteShape;
}

/** Where each station of the route stands. Coastal stations face the sea with their water side. */
export function placeSites(route: StationId[]): Site[] {
  return route.map((id, index) => {
    const shape = SITE_SHAPES[id];
    let x: number, z: number, yaw: number, base: number;
    // Inland stations turn their front (local +z, where the camera stands) towards the island's middle.
    const facing = (px: number, pz: number) => Math.atan2(-px, 4 - pz);
    if (index === 0) [x, z, yaw, base] = [-24, 8, facing(-24, 8), 0.6];
    else if (index === 1) [x, z, yaw, base] = [-5, 24, facing(-5, 24), 0.6];
    else if (index === 2) {
      const th = 0.9;
      const coastal = id === "barely";
      const r = islandRadius(th) - (coastal ? 8 : 15);
      [x, z] = [Math.cos(th) * r, Math.sin(th) * r];
      // The ramp's sea side (local −x) points out to sea; its beach (local y = 0) is a dry berm above the sea.
      yaw = coastal ? Math.PI - th : facing(x, z);
      base = coastal ? SEA_LEVEL + BEACH_BERM : 0.6;
    } else if (index === 3)
      [x, z, yaw, base] = [27, 1, Math.PI / 2, 0.6]; // ravine runs east–west, opening to the sea
    else {
      const th = -0.95;
      const r = islandRadius(th) - 3;
      [x, z] = [Math.cos(th) * r, Math.sin(th) * r];
      yaw = -th; // local +x points out to sea
      base = 0;
    }
    return { id, index, pos: new Vector3(x, base, z), yaw, shape };
  });
}

/** World → site-local (x, z). */
function toLocal(s: Site, x: number, z: number): [number, number] {
  const dx = x - s.pos.x,
    dz = z - s.pos.z;
  const c = Math.cos(s.yaw),
    sn = Math.sin(s.yaw);
  // rotation.y = yaw maps local (lx, lz) to world (lx·c + lz·s, −lx·s + lz·c).
  return [dx * c - dz * sn, dx * sn + dz * c];
}

/** Site-local → world. */
export function siteToWorld(s: Site, local: Vector3): Vector3 {
  const c = Math.cos(s.yaw),
    sn = Math.sin(s.yaw);
  return new Vector3(s.pos.x + local.x * c + local.z * sn, s.pos.y + local.y, s.pos.z - local.x * sn + local.z * c);
}

const smooth = (u: number) => {
  const t = clamp(u, 0, 1);
  return t * t * (3 - 2 * t);
};

export class Terrain {
  constructor(readonly sites: Site[]) {}

  height(x: number, z: number): number {
    let y = naturalHeight(x, z);
    for (const s of this.sites) {
      const [lx, lz] = toLocal(s, x, z);
      const sh = s.shape;
      const w = smooth((sh.r2 - Math.hypot(lx, lz)) / (sh.r2 - sh.r1));
      if (w > 0) y += (s.pos.y + (sh.local ? sh.local(lx, lz) : 0) - y) * w;
      const rv = sh.ravine;
      if (rv && Math.abs(lx) < rv.halfWidth) {
        const wz = smooth((rv.halfLength + rv.fade - Math.abs(lz)) / rv.fade);
        const floor = s.pos.y + rv.floor;
        if (y > floor) y += (floor - y) * wz;
      }
    }
    return y;
  }

  /** Where people stand: the terrain, or a station's walkable deck above it. */
  ground(x: number, z: number): number {
    let y = this.height(x, z);
    for (const s of this.sites) {
      if (!s.shape.deck) continue;
      const [lx, lz] = toLocal(s, x, z);
      const d = s.shape.deck(lx, lz);
      if (d !== null) y = Math.max(y, s.pos.y + d);
    }
    return y;
  }

  /** 0..1, how much the ground here is a station's sand. */
  sand(x: number, z: number): number {
    let w = 0;
    for (const s of this.sites) {
      if (!s.shape.sand) continue;
      const [lx, lz] = toLocal(s, x, z);
      w = Math.max(w, smooth((s.shape.r2 - 1 - Math.hypot(lx, lz)) / (s.shape.r2 - s.shape.r1)));
    }
    return w;
  }

  mesh(): Mesh {
    const size = 120;
    const seg = 200;
    const g = new PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.height(pos.getX(i), pos.getZ(i)));
    const flat = g.toNonIndexed();
    g.dispose();
    const p = flat.getAttribute("position");
    const col = new Float32Array(p.count * 3);
    const c = new Color();
    const r = rng(5);
    for (let i = 0; i < p.count; i += 3) {
      const y0 = p.getY(i),
        y1 = p.getY(i + 1),
        y2 = p.getY(i + 2);
      const y = (y0 + y1 + y2) / 3;
      const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
      const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const slope = Math.max(Math.abs(y0 - y1), Math.abs(y0 - y2), Math.abs(y1 - y2)) / 0.6;
      if (y < -0.25) c.setHex(y < -1.2 ? 0xc9b277 : 0xd8c27e);
      else if (slope > 1.6) c.setHex(y > 1.5 ? 0x8d8274 : 0x9c9081);
      else if (y < 0.45 || this.sand(cx, cz) > 0.5) c.setHex(PAL.sand);
      else if (y > 7.5 || slope > 1.0) c.setHex(y > 8 ? 0x9a9286 : PAL.rock);
      else c.setHex(y > 4 ? 0x4f9238 : y > 2 ? 0x62a944 : PAL.grass);
      c.multiplyScalar(0.94 + r() * 0.1);
      for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
    }
    flat.setAttribute("color", new Float32BufferAttribute(col, 3));
    flat.computeVertexNormals();
    const m = new Mesh(flat, mat(0xffffff, { vertexColors: true }));
    m.receiveShadow = true;
    return m;
  }
}

// ---------- world ----------

export type SiteState = "locked" | "open" | "solved";

export interface Peer {
  id: string;
  name: string;
  color: number;
  x: number;
  z: number;
  r: number;
}

interface Walker {
  g: Group;
  tag: Sprite;
  target: Vector3;
  yaw: number;
  key: string;
}

const SPAWN = new Vector3(0, 0, 4);
/** Top of the highest mountain (the natural hill in the north-west), where the radio reaches the rescue ship. */
export const SUMMIT = new Vector3(-14, 0, -22);

/** Radio progress shown on the island: none, the radio works, the ship answered. */
export type RadioStage = "none" | "ready" | "done";
/** Fuselage centre of the plane wreck in the hydraulika site's local coordinates (stations/hydraulika.ts builds it). */
const WRECK_LOCAL = new Vector3(0, 0.6, -3.2);
const SUN_DIR = new Vector3(-0.45, 1, 0.55).normalize();
const WALK = 4.5;
const RUN = 8;
const PLAYER_R = 0.4;

export interface WorldOptions {
  /** Player avatar (walking); omit for a decorative / spectator world. */
  player?: { name: string; color: number };
  /** Fired when the player comes near a station (or leaves: null). */
  onNear?(id: StationId | null): void;
  /** Player pressed E / Enter near a station. */
  onEnter?(id: StationId): void;
  /** Player moved (for syncing the position to the group). */
  onMove?(x: number, z: number, r: number): void;
}

export class World implements StageView {
  readonly scene = new Scene();
  readonly camera: CameraSpec = { position: [6, 58, 76], target: [0, 0, 2], fov: 42, minDistance: 20, maxDistance: 140, maxPolarAngle: Math.PI * 0.42 };
  readonly sites: Site[];
  readonly terrain: Terrain;
  private sea: Water;
  private sun: DirectionalLight;
  private roots = new Map<StationId, Group>();
  private signs = new Map<StationId, { sprite: Sprite | null; state: SiteState; title: string; number: number }>();
  private updaters = new Set<(dt: number, t: number) => void>();
  private player: Walker | null = null;
  private peers = new Map<string, Walker>();
  private keys = new Set<string>();
  /** null = walking (or decorative); otherwise the open station. */
  private focus: StationId | null = null;
  private near: StationId | null = null;
  private lastSent = { x: 0, z: 0, r: 0, at: 0 };
  /** The intro plays: people, stations and signs are hidden. */
  private cinematic = false;
  /** A panel over the island takes the keyboard (the radio tuner): no walking. */
  private frozen = false;

  constructor(
    private stage: Stage,
    route: { id: StationId; number: number; title: string }[],
    private o: WorldOptions = {},
  ) {
    this.sites = placeSites(route.map((r) => r.id));
    this.terrain = new Terrain(this.sites);
    const s = this.scene;
    this.sun = environment(s, { shadowRadius: 24, center: SPAWN.clone(), fogNear: 70, fogFar: 200 });
    this.ground = this.terrain.mesh();
    s.add(this.ground);
    this.sea = water(420, 420, { amp: 0.07, cell: 6, opacity: 0.72 });
    this.sea.mesh.position.y = 0.02;
    s.add(this.sea.mesh);
    this.decorate();
    this.buildSummit();
    for (const site of this.sites) {
      const root = new Group();
      root.position.copy(site.pos);
      root.rotation.y = site.yaw;
      s.add(root);
      this.roots.set(site.id, root);
      const r = route[site.index];
      this.signs.set(site.id, { sprite: null, state: "locked", title: r.title, number: r.number });
      this.paintSign(site);
    }
    if (o.player) {
      const g = person({ shirt: o.player.color, height: 1.6 });
      const tag = label(o.player.name, { size: 0.42, background: "rgba(255,255,255,0.88)" });
      const p = SPAWN.clone();
      p.y = this.terrain.ground(p.x, p.z);
      g.position.copy(p);
      s.add(g, tag);
      this.player = { g, tag, target: p.clone(), yaw: -Math.PI / 2, key: "" };
      g.rotation.y = this.player.yaw;
      window.addEventListener("keydown", this.onKey);
      window.addEventListener("keyup", this.onKey);
      window.addEventListener("blur", this.onBlur);
      stage.canvas.addEventListener("pointerdown", this.onPointerDown);
      stage.canvas.addEventListener("pointerup", this.onPointerUp);
      this.marker = new Mesh(new RingGeometry(0.3, 0.42, 20), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
      this.marker.rotation.x = -Math.PI / 2;
      this.marker.visible = false;
      s.add(this.marker);
    }
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("blur", this.onBlur);
    this.stage.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.stage.canvas.removeEventListener("pointerup", this.onPointerUp);
    disposeTree(this.scene);
  }

  // ---------- tap / click to walk (tablets) ----------

  private ground: Mesh;
  private marker: Mesh | null = null;
  /** Where a click sent the player (cleared by arrival, a blocked step, or keyboard input). */
  private goal: Vector3 | null = null;
  private downAt: { x: number; y: number } | null = null;

  private onPointerDown = (e: PointerEvent) => {
    this.downAt = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = (e: PointerEvent) => {
    const d = this.downAt;
    this.downAt = null;
    if (!d || this.focus || this.frozen || !this.player || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // a camera drag
    const r = this.stage.canvas.getBoundingClientRect();
    const ndc = new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new Raycaster();
    ray.setFromCamera(ndc, this.stage.camera);
    const hit = ray.intersectObject(this.ground, false)[0];
    if (!hit || hit.point.y < -0.08) return;
    this.goal = hit.point.clone();
    this.marker!.position.set(hit.point.x, hit.point.y + 0.05, hit.point.z);
    this.marker!.visible = true;
  };

  /** Parent group for a station's content (site-local coordinates). */
  stationRoot(id: StationId): Group {
    return this.roots.get(id)!;
  }

  site(id: StationId): Site | undefined {
    return this.sites.find((s) => s.id === id);
  }

  /** A station's local camera spec in world coordinates. */
  stationCamera(id: StationId, spec: CameraSpec): CameraSpec {
    const s = this.site(id)!;
    const p = siteToWorld(s, new Vector3(...spec.position));
    const t = siteToWorld(s, new Vector3(...spec.target));
    return { ...spec, position: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
  }

  /** Run every frame (station hosts). */
  addUpdater(fn: (dt: number, t: number) => void): () => void {
    this.updaters.add(fn);
    return () => this.updaters.delete(fn);
  }

  // ---------- camera modes ----------

  /** Camera to an open station (null = back to following the player, or to the overview). */
  setFocus(id: StationId | null, spec?: CameraSpec): void {
    this.focus = id;
    this.keys.clear();
    // The open station's floating sign would hang right in front of its camera.
    for (const [sid, sign] of this.signs) if (sign.sprite) sign.sprite.visible = sid !== id;
    if (id && spec) {
      this.stage.frame(this.stationCamera(id, spec), { fly: true });
      return;
    }
    this.followCamera(true);
  }

  private followCamera(fly: boolean, dur?: number): void {
    if (!this.player) {
      this.stage.frame(this.camera, { fly, dur });
      return;
    }
    const p = this.player.g.position;
    const back = new Vector3(Math.cos(this.player.yaw + Math.PI), 0, -Math.sin(this.player.yaw + Math.PI));
    const pos = p.clone().addScaledVector(back, 9).add(new Vector3(0, 6.5, 0));
    this.stage.frame(
      { position: [pos.x, pos.y, pos.z], target: [p.x, p.y + 1.2, p.z], fov: 50, minDistance: 3.5, maxDistance: 26, maxPolarAngle: Math.PI * 0.46 },
      { fly, dur },
    );
  }

  /** Initial camera: behind the player when walking, else the overview. */
  start(flyDur = 0): void {
    this.stage.show(this, { fly: flyDur > 0 });
    this.followCamera(flyDur > 0, flyDur || undefined);
  }

  // ---------- intro cinematic ----------

  /** Hide (on) or show again the people, the stations and their signs, e.g. while the intro borrows this scene.
   *  keepSites: keep the stations themselves visible, without their name signs (the fly-over). */
  setCinematic(on: boolean, keepSites = false): void {
    this.cinematic = on;
    if (!on) this.sea.mesh.position.set(0, this.sea.mesh.position.y, 0);
    this.keys.clear();
    this.goal = null;
    if (this.marker) this.marker.visible = false;
    const vis = !on;
    if (this.player) this.player.g.visible = this.player.tag.visible = vis;
    for (const w of this.peers.values()) w.g.visible = w.tag.visible = vis;
    for (const root of this.roots.values()) root.visible = vis || keepSites;
    for (const [sid, sign] of this.signs) if (sign.sprite) sign.sprite.visible = vis && sid !== this.focus;
  }

  /** Stop (on) or allow walking, e.g. while a panel over the island uses the arrow keys. */
  setFrozen(on: boolean): void {
    this.frozen = on;
    this.keys.clear();
    this.goal = null;
    if (this.marker) this.marker.visible = false;
  }

  /** Height of what stands at world (x, z): the terrain or a visible part of the station's scene (a rock, a deck). */
  surfaceAt(id: StationId, x: number, z: number): number {
    let y = this.terrain.ground(x, z);
    const root = this.roots.get(id);
    if (root?.visible) {
      const meshes: Mesh[] = [];
      root.updateMatrixWorld(true);
      root.traverseVisible((o) => {
        if ((o as Mesh).isMesh) meshes.push(o as Mesh);
      });
      const ray = new Raycaster(new Vector3(x, y + 30, z), new Vector3(0, -1, 0));
      const hit = ray.intersectObjects(meshes, false)[0];
      if (hit) y = Math.max(y, hit.point.y);
    }
    return y;
  }

  /** Take out the things a station marks with userData.storyItem (its crate, radio, barrel…) while a scene shows the
   *  item elsewhere – no two crates. Detached rather than hidden: the station may keep setting their visibility.
   *  Returns a function that puts them back. */
  hideStoryItems(id: StationId): () => void {
    const taken: [Object3D, Object3D][] = [];
    this.roots.get(id)?.traverse((o) => {
      if (o.userData.storyItem && o.parent) taken.push([o, o.parent]);
    });
    for (const [o, parent] of taken) parent.remove(o);
    return () => {
      for (const [o, parent] of taken) parent.add(o);
    };
  }

  /** The player's ground height and distance from the summit (null without a player). */
  playerHeight(): { y: number; toSummit: number } | null {
    const p = this.player?.g.position;
    if (!p) return null;
    return { y: this.terrain.ground(p.x, p.z), toSummit: Math.hypot(p.x - SUMMIT.x, p.z - SUMMIT.z) };
  }

  /** Sea waves and the shadow-casting sun around `focus`, for a view that borrows this scene. */
  scenery(time: number, focus: Vector3, seaUnder?: Vector3): void {
    // The sea plane is 420 m wide around the island; a camera far out would see its edge, so it can follow (snapped to
    // whole wave cells, the waves stay put).
    if (seaUnder) this.sea.mesh.position.set(Math.round(seaUnder.x / 6) * 6, this.sea.mesh.position.y, Math.round(seaUnder.z / 6) * 6);
    this.sea.update(time);
    this.sun.position.copy(focus).addScaledVector(SUN_DIR, 60);
    this.sun.target.position.copy(focus);
  }

  /** Where the plane wreck lies (the hydraulika site's background): fuselage centre and the nose's heading. */
  wreckPose(): { pos: Vector3; yaw: number } | null {
    const s = this.site("hydraulika");
    return s ? { pos: siteToWorld(s, WRECK_LOCAL), yaw: s.yaw } : null;
  }

  // ---------- the summit, the radio and the rescue ship ----------

  private summit = { mast: new Group(), stage: "none" as RadioStage };
  private ship: Ship | null = null;

  /** Where the radio works best: the mountain top (with its ground height). */
  summitPos(): Vector3 {
    return SUMMIT.clone().setY(this.terrain.ground(SUMMIT.x, SUMMIT.z));
  }

  /** Where the rescue ship waits: out at sea beyond the raft's lagoon (or off the north-east coast). */
  shipPose(): { pos: Vector3; yaw: number } {
    const s = this.site("vor");
    if (s) return { pos: siteToWorld(s, new Vector3(34, 0, 8)).setY(0), yaw: s.yaw + Math.PI / 2 };
    return { pos: new Vector3(48, 0, -40), yaw: 0.6 };
  }

  /** The rescue ship (built on first use), anchored at shipPose(). */
  rescueShip(): Ship {
    if (!this.ship) {
      this.ship = buildShip();
      const p = this.shipPose();
      this.ship.root.position.copy(p.pos);
      this.ship.root.rotation.y = p.yaw;
      this.ship.root.visible = false;
      this.scene.add(this.ship.root);
      const ship = this.ship;
      this.addUpdater((_dt, t) => {
        if (!ship.root.visible) return;
        ship.update(t);
        ship.root.position.y = 0.12 * Math.sin(t * 0.9);
        ship.root.rotation.z = 0.02 * Math.sin(t * 0.7);
      });
    }
    return this.ship;
  }

  private buildSummit(): void {
    const top = this.summitPos();
    const g = new Group();
    g.position.copy(top);
    // just a cairn: the players have to find the highest point themselves (only the signal meter helps)
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      g.add(at(rock(0.35, 0.28, 0.32, 300 + i, 0x9a9286), Math.cos(a) * 0.55, 0.1 + (i > 4 ? 0.3 : 0), Math.sin(a) * 0.55 - 1.4));
    }
    // radio mast put up by the castaways (after the call)
    const m = this.summit.mast;
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]) m.add(rod(new Vector3(x, 0, z + 1.2), new Vector3(0, 5.5, 1.2), 0.05, PAL.metalDark));
    m.add(at(cyl(0.03, 1.4, PAL.metalDark, 6), 0, 6.2, 1.2));
    m.add(at(box(0.6, 0.35, 0.3, 0x33522e), 0.6, 0.18, 2.0));
    m.visible = false;
    g.add(m);
    this.scene.add(g);
  }

  /** Show the radio progress on the island (the mast on the summit and the anchored ship after the call). */
  setRadio(stage: RadioStage): void {
    this.summit.stage = stage;
    this.summit.mast.visible = stage === "done";
    if (stage === "done") this.rescueShip().root.visible = true;
    else if (this.ship) this.ship.root.visible = false;
  }

  // ---------- site signs ----------

  setStates(states: Map<StationId, SiteState>): void {
    for (const site of this.sites) {
      const sign = this.signs.get(site.id)!;
      const next = states.get(site.id) ?? "locked";
      if (sign.state === next && sign.sprite) continue;
      sign.state = next;
      this.paintSign(site);
    }
  }

  private paintSign(site: Site): void {
    const sign = this.signs.get(site.id)!;
    const txt = `${sign.number} · ${sign.title}${sign.state === "solved" ? " ✓" : sign.state === "locked" ? " 🔒" : ""}`;
    const bg = sign.state === "solved" ? "rgba(40,140,60,0.92)" : sign.state === "locked" ? "rgba(90,96,104,0.85)" : "rgba(255,252,240,0.95)";
    if (sign.sprite) {
      this.scene.remove(sign.sprite);
      disposeTree(sign.sprite);
    }
    const sprite = label(txt, { size: 0.8, background: bg, color: sign.state === "open" ? "#1d2733" : "#ffffff" });
    sprite.position.copy(site.pos).add(new Vector3(0, site.shape.signY, 0));
    sprite.userData.baseY = sprite.position.y;
    sprite.visible = this.focus !== site.id && !this.cinematic;
    this.scene.add(sprite);
    sign.sprite = sprite;
  }

  // ---------- peers ----------

  setPeers(list: Peer[]): void {
    const seen = new Set<string>();
    for (const p of list) {
      seen.add(p.id);
      let w = this.peers.get(p.id);
      const key = `${p.name}|${p.color}`;
      if (!w || w.key !== key) {
        if (w) this.removeWalker(w);
        const g = person({ shirt: p.color, height: 1.6 });
        const tag = label(p.name, { size: 0.42, background: "rgba(255,255,255,0.88)" });
        const y = this.terrain.ground(p.x, p.z);
        g.position.set(p.x, y, p.z);
        g.visible = tag.visible = !this.cinematic;
        this.scene.add(g, tag);
        w = { g, tag, target: new Vector3(p.x, y, p.z), yaw: p.r, key };
        this.peers.set(p.id, w);
      }
      w.target.set(p.x, this.terrain.ground(p.x, p.z), p.z);
      w.yaw = p.r;
    }
    for (const [id, w] of this.peers)
      if (!seen.has(id)) {
        this.removeWalker(w);
        this.peers.delete(id);
      }
  }

  private removeWalker(w: Walker): void {
    this.scene.remove(w.g, w.tag);
    disposeTree(w.tag);
  }

  // ---------- walking ----------

  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (this.focus || this.frozen) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (["w", "a", "s", "d", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Shift"].includes(k)) {
      if (e.type === "keydown") this.keys.add(k);
      else this.keys.delete(k);
      if (k.startsWith("Arrow")) e.preventDefault();
    }
    if (e.type === "keydown" && (k === "e" || k === "Enter") && this.near && !e.repeat) {
      e.preventDefault();
      this.o.onEnter?.(this.near);
    }
  };

  private onBlur = () => this.keys.clear();

  /** Can the player stand at (x, z), coming from height `from`, moving `step` metres? */
  private walkable(x: number, z: number, from: number, step: number): boolean {
    const y = this.terrain.ground(x, z);
    if (y < -0.08) return false; // sea
    if (Math.abs(y - from) > Math.max(0.12, step * 1.1)) return false; // cliff / ravine wall
    for (const s of this.sites) {
      const [lx, lz] = toLocal(s, x, z);
      for (const [bx, bz, br] of s.shape.blockers) if (Math.hypot(lx - bx, lz - bz) < br + PLAYER_R) return false;
    }
    return true;
  }

  private walk(dt: number): void {
    const pl = this.player!;
    const k = this.keys;
    const fwd = (k.has("w") || k.has("ArrowUp") ? 1 : 0) - (k.has("s") || k.has("ArrowDown") ? 1 : 0);
    const side = (k.has("d") || k.has("ArrowRight") ? 1 : 0) - (k.has("a") || k.has("ArrowLeft") ? 1 : 0);
    const pos = pl.g.position;
    let moving = false;
    let dir: Vector3 | null = null;
    if (fwd || side) {
      this.goal = null;
      // Directions relative to the camera.
      const cam = this.stage.camera.position;
      const f = new Vector3(pos.x - cam.x, 0, pos.z - cam.z).normalize();
      const r = new Vector3(-f.z, 0, f.x);
      dir = f.multiplyScalar(fwd).addScaledVector(r, side).normalize();
    } else if (this.goal) {
      const to = new Vector3(this.goal.x - pos.x, 0, this.goal.z - pos.z);
      if (to.length() < 0.3) this.goal = null;
      else dir = to.normalize();
    }
    if (this.marker) this.marker.visible = !!this.goal;
    if (dir) {
      const step = (k.has("Shift") ? RUN : WALK) * dt;
      const tryMove = (dx: number, dz: number) => {
        if (!this.walkable(pos.x + dx, pos.z + dz, pos.y, Math.hypot(dx, dz))) return false;
        pos.x += dx;
        pos.z += dz;
        return true;
      };
      // Slide along obstacles: full step, else each axis alone.
      moving = tryMove(dir.x * step, dir.z * step) || tryMove(dir.x * step, 0) || tryMove(0, dir.z * step);
      if (!moving) this.goal = null;
      const want = Math.atan2(-dir.z, dir.x);
      let d = want - pl.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      pl.yaw += d * Math.min(1, dt * 12);
    }
    const ground = this.terrain.ground(pos.x, pos.z);
    pos.y = ground + (moving ? Math.abs(Math.sin(performance.now() / 90)) * 0.05 : 0);
    pl.g.rotation.y = pl.yaw;
    // Nearest station within reach.
    let near: StationId | null = null;
    let best = Infinity;
    for (const s of this.sites) {
      const d = Math.hypot(pos.x - s.pos.x, pos.z - s.pos.z);
      if (d < s.shape.zone && d < best) {
        best = d;
        near = s.id;
      }
    }
    if (near !== this.near) {
      this.near = near;
      this.o.onNear?.(near);
    }
    const now = performance.now();
    const l = this.lastSent;
    if (now - l.at > 200 && (Math.abs(l.x - pos.x) + Math.abs(l.z - pos.z) > 0.05 || Math.abs(l.r - pl.yaw) > 0.1)) {
      this.lastSent = { x: pos.x, z: pos.z, r: pl.yaw, at: now };
      this.o.onMove?.(pos.x, pos.z, pl.yaw);
    }
  }

  /** Player position (for the initial sync). */
  playerPos(): { x: number; z: number; r: number } | null {
    const p = this.player;
    return p ? { x: p.g.position.x, z: p.g.position.z, r: p.yaw } : null;
  }

  /** Put the player somewhere (restored position after a reconnect). */
  placePlayer(x: number, z: number, r: number): void {
    if (!this.player) return;
    const y = this.terrain.ground(x, z);
    if (y < -0.08) return;
    this.player.g.position.set(x, y, z);
    this.player.yaw = r;
    if (!this.focus) this.followCamera(false);
  }

  get nearStation(): StationId | null {
    return this.near;
  }

  // ---------- frame ----------

  update(dt: number, time: number): void {
    this.sea.update(time);
    const ctl = this.stage.controls;
    let focus: Vector3;
    if (this.player && !this.focus) {
      const before = this.player.g.position.clone();
      this.walk(dt);
      const p = this.player.g.position;
      // The orbit camera follows the player (keeps the user's chosen angle and distance).
      if (!this.stage.flying) {
        const delta = p.clone().sub(before);
        delta.y = 0;
        this.stage.camera.position.add(delta);
        ctl.target.set(p.x, p.y + 1.2, p.z);
      }
      focus = p.clone();
    } else focus = ctl.target.clone();
    if (this.player) this.player.tag.position.copy(this.player.g.position).add(new Vector3(0, 2.2, 0));
    for (const w of this.peers.values()) {
      const d = w.target.clone().sub(w.g.position);
      const len = d.length();
      if (len > 0.02) w.g.position.addScaledVector(d, Math.min(1, dt * 6));
      let dy = w.yaw - w.g.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      w.g.rotation.y += dy * Math.min(1, dt * 8);
      w.tag.position.copy(w.g.position).add(new Vector3(0, 2.2, 0));
    }
    // Shadows follow what the camera looks at.
    this.sun.position.copy(focus).addScaledVector(SUN_DIR, 60);
    this.sun.target.position.copy(focus);
    for (const sign of this.signs.values())
      if (sign.sprite) sign.sprite.position.y = sign.sprite.userData.baseY + Math.sin(time * 1.5 + sign.number) * 0.1;
    this.fadeStationLabels();
    for (const fn of this.updaters) fn(dt, time);
  }

  /**
   * Station labels (scale marks, force names) draw on top of everything; from afar they would float over hills and
   * palms. Fade them out with the camera distance (the open station is close, so it keeps them).
   */
  private fadeStationLabels(): void {
    const cam = this.stage.camera.position;
    const wp = new Vector3();
    for (const root of this.roots.values())
      root.traverse((o) => {
        if (!(o as Sprite).isSprite) return;
        const m = (o as Sprite).material;
        const base = (m.userData.baseOpacity ??= m.opacity);
        m.opacity = base * clamp((26 - o.getWorldPosition(wp).distanceTo(cam)) / 8, 0, 1);
      });
  }

  // ---------- decoration ----------

  private decorate(): void {
    const s = this.scene;
    const r = rng(42);
    const t = this.terrain;
    const clear = (x: number, z: number, pad: number) => {
      if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 4) return false;
      if (Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 4.5) return false;
      for (const site of this.sites) {
        const [lx, lz] = toLocal(site, x, z);
        if (Math.hypot(lx, lz) < site.shape.r1 + pad) return false;
        if (site.shape.ravine && Math.abs(lx) < site.shape.ravine.halfWidth + 1.5 && Math.abs(lz) < site.shape.ravine.halfLength + site.shape.ravine.fade) return false;
      }
      return true;
    };
    for (let i = 0; i < 140; i++) {
      const th = r() * Math.PI * 2;
      const dd = 0.7 + r() * 0.24;
      const x = Math.cos(th) * islandRadius(th) * dd;
      const z = Math.sin(th) * islandRadius(th) * dd;
      const y = t.height(x, z);
      if (y < 0.05 || !clear(x, z, 1)) continue;
      const p = palm(3.2 + r() * 2.6, i * 7 + 1, 0.3);
      p.position.set(x, y, z);
      p.rotation.y = r() * 6.28;
      s.add(p);
    }
    for (let i = 0; i < 220; i++) {
      const x = (r() - 0.5) * 76;
      const z = (r() - 0.5) * 76;
      const y = t.height(x, z);
      if (y < 0.45 || !clear(x, z, 0.5)) continue;
      const o = r() < 0.55 ? bush(0.6 + r() * 0.7, i + 100) : rock(0.4 + r() * 0.7, 0.3 + r() * 0.5, 0.4 + r() * 0.6, i + 200);
      o.position.x = x;
      o.position.z = z;
      o.position.y += y - 0.05;
      s.add(o);
    }
    // Camp where the castaways start: fire and logs.
    const camp = new Group();
    camp.add(at(cyl(0.6, 0.15, 0x6b675f, 8), 0, 0.07, 0));
    camp.add(at(new Mesh(new IcosahedronGeometry(0.35, 0), new MeshBasicMaterial({ color: 0xffa040 })), 0, 0.35, 0));
    for (const a of [0.4, 2.5, 4.6]) {
      const log = cyl(0.15, 1.4, PAL.wood, 7);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = a;
      camp.add(at(log, Math.cos(a) * 1.6, 0.15, Math.sin(a) * 1.6));
    }
    const c = SPAWN.clone().add(new Vector3(0, 0, -3));
    camp.position.set(c.x, t.height(c.x, c.z), c.z);
    s.add(camp);
  }
}
