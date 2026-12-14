// The island hub: low-poly island in the sea with the five station sites, signs showing each station's state,
// group members standing where they work, and the raft sailing away once the group escapes.
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type MeshLambertMaterial,
  type PerspectiveCamera,
  Raycaster,
  Scene,
  Sprite,
  Vector2,
  Vector3,
} from "three";
import type { StationId } from "../../shared/stations/types";
import { PAL, at, barrel, box, bush, crate, cyl, disposeTree, environment, label, mat, palm, person, rng, rock, rod, water, type Water } from "./kit";
import type { CameraSpec, StageView } from "./stage";

export type SiteState = "locked" | "open" | "solved" | "hidden";

export interface Presence {
  id: string;
  name: string;
  at: StationId | null;
  color: number;
}

/** Site of each station slot (index = position on the route). */
const SITES: { x: number; z: number; face: number }[] = [
  { x: -13.5, z: 5, face: 0.6 },
  { x: -6, z: 11.5, face: 0.2 },
  { x: 3.5, z: 12, face: -0.1 },
  { x: 11.5, z: 1.5, face: -0.7 },
  { x: 16.5, z: 9.5, face: -1.2 },
];
const CAMP = new Vector3(-1.5, 0, 3.5);

function islandRadius(th: number): number {
  return 21 + 2.6 * Math.sin(3 * th + 1) + 1.6 * Math.sin(5 * th + 2.2) + 1.2 * Math.cos(2 * th);
}

/** Terrain height: underwater shelf, beach ramp, grass plateau, a hill in the north-west and a rocky ridge in the east. */
export function terrainHeight(x: number, z: number): number {
  const th = Math.atan2(z, x);
  const d = Math.hypot(x, z) / islandRadius(th);
  let y: number;
  if (d > 1.12) y = -1.6;
  else if (d > 1) y = -1.6 * ((d - 1) / 0.12) + 0.0 * (1 - (d - 1) / 0.12) - 0.05;
  else if (d > 0.82) y = 0.5 * ((1 - d) / 0.18);
  else y = 0.5 + 0.12 * Math.sin(x * 0.6) * Math.cos(z * 0.5);
  const hill = 7.5 * Math.exp(-((x + 4) ** 2 + (z + 7) ** 2) / 40);
  const ridge = 3.2 * Math.exp(-((x - 13) ** 2) / 6 - ((z + 4) ** 2) / 30);
  if (d <= 1) y += (hill + ridge) * Math.min(1, (1 - d) / 0.25);
  return y;
}

function terrainMesh(): Mesh {
  const size = 64;
  const seg = 72;
  const g = new PlaneGeometry(size, size, seg, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrainHeight(pos.getX(i), pos.getZ(i)));
  const flat = g.toNonIndexed();
  const p = flat.getAttribute("position");
  const col = new Float32Array(p.count * 3);
  const c = new Color();
  const r = rng(5);
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const slope = Math.max(Math.abs(p.getY(i) - p.getY(i + 1)), Math.abs(p.getY(i) - p.getY(i + 2)));
    if (y < -0.3) c.setHex(0xd8c27e);
    else if (y < 0.42) c.setHex(PAL.sand);
    else if (y > 6 || slope > 1.1) c.setHex(y > 6.5 ? 0x9a9286 : PAL.rock);
    else c.setHex(y > 3.2 ? 0x4f9238 : y > 1.4 ? 0x62a944 : PAL.grass);
    c.multiplyScalar(0.94 + r() * 0.1);
    for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
  }
  flat.setAttribute("color", new Float32BufferAttribute(col, 3));
  flat.computeVertexNormals();
  const m = new Mesh(flat, mat(0xffffff, { vertexColors: true }));
  m.receiveShadow = true;
  return m;
}

const ground = (x: number, z: number) => Math.max(0, terrainHeight(x, z));

// ---------- site vignettes ----------

function vignette(id: StationId): Group {
  const g = new Group();
  switch (id) {
    case "paka": {
      g.add(at(crate(0.9, 0.45, 0.8), 0, 0, 0));
      g.add(at(box(1.0, 0.6, 0.9, 0x6b737b), 0, 0.75, 0));
      g.add(at(box(1.05, 0.08, 0.95, 0xbf3a2a), 0, 1.09, 0));
      g.add(at(rock(0.45, 0.35, 0.4, 3, 0x9a948a), -1.2, 0, 0.9));
      g.add(rod(new Vector3(-1.2, 0.75, 0.9), new Vector3(1.6, 1.5, 0.9), 0.07, PAL.wood));
      break;
    }
    case "hydraulika": {
      const body = cyl(1.0, 6, 0xdfe2e6, 10);
      body.rotation.z = Math.PI / 2;
      body.rotation.y = 0.3;
      g.add(at(body, 0, 0.75, -1.6));
      const nose = cyl(0.01, 1.3, 0xdfe2e6, 10, 1.0);
      nose.rotation.z = -Math.PI / 2;
      nose.rotation.y = 0.3;
      g.add(at(nose, 3.5, 0.75, -2.65));
      const wing = box(3.2, 0.1, 1.0, 0xc9ced4);
      wing.rotation.y = 0.5;
      g.add(at(wing, -1.4, 0.12, 0.4));
      g.add(at(box(0.5, 0.25, 0.35, 0x334d2c), 1.2, 0.12, 0.6));
      g.add(at(cyl(0.2, 0.5, 0x9aa3ad, 8), 0.2, 0.25, 0.8));
      break;
    }
    case "barely": {
      const cliff = rock(1.6, 1.3, 1.4, 9, 0x8a7f72);
      g.add(at(cliff, 1.2, 0, -0.4));
      const ramp = box(3.0, 0.06, 1.0, 0xb8bec6);
      ramp.rotation.z = 0.45;
      g.add(at(ramp, -0.9, 0.75, 0.3));
      for (let i = 0; i < 3; i++) g.add(at(barrel(0.22, 0.6, PAL.blue, true), -2.2 + i * 0.5, 0.3, 1.2));
      break;
    }
    case "pristresek":
    case "stavba": {
      for (const [x, z, hgt] of [
        [-0.9, -0.8, 1.2],
        [0.9, -0.8, 2.0],
        [-0.9, 0.8, 1.2],
        [0.9, 0.8, 2.0],
      ])
        g.add(at(cyl(0.06, hgt, PAL.woodDark, 6), x, hgt / 2, z));
      const roof = box(2.3, 0.08, 2.0, PAL.leaf);
      roof.rotation.z = Math.atan2(0.8, 1.8);
      g.add(at(roof, 0, 1.65, 0));
      g.add(rod(new Vector3(-0.9, 0.1, 0.82), new Vector3(0.9, 1.9, 0.82), 0.04, PAL.woodLight));
      g.add(at(crate(0.5, 0.35, 0.4), -0.2, 0, 0));
      break;
    }
    case "kladky": {
      g.add(at(rock(1.3, 1.8, 1.2, 13, 0x8a7f72), 1.6, 0, -0.6));
      g.add(rod(new Vector3(-1.2, 0, 0), new Vector3(-0.6, 3.2, 0), 0.08, PAL.wood));
      g.add(rod(new Vector3(1.0, 0, 0), new Vector3(0.4, 3.2, 0), 0.08, PAL.wood));
      const beam = cyl(0.1, 1.8, PAL.wood, 6);
      beam.rotation.z = Math.PI / 2;
      g.add(at(beam, -0.1, 3.2, 0));
      const wheel = cyl(0.25, 0.1, PAL.metalDark, 10);
      wheel.rotation.x = Math.PI / 2;
      g.add(at(wheel, -0.1, 2.8, 0));
      g.add(rod(new Vector3(-0.1, 2.6, 0), new Vector3(-0.1, 0.8, 0), 0.025, PAL.rope));
      g.add(at(crate(0.8, 0.5, 0.6), -0.1, 0.2, 0));
      break;
    }
    case "vor": {
      // Logs + barrels lying ready on the beach (the raft itself is separate so it can sail away).
      for (let i = 0; i < 3; i++) {
        const log = cyl(0.14, 1.8, PAL.wood, 7);
        log.rotation.x = Math.PI / 2;
        g.add(at(log, -1.6 + i * 0.3, 0.14, 1.4));
      }
      g.add(at(barrel(0.25, 0.6, PAL.blue, true), -2.1, 0.3, 0.2));
      g.add(at(box(0.3, 0.42, 0.4, PAL.red), -2.2, 0.21, 0.8));
      break;
    }
  }
  return g;
}

function raftModel(): Group {
  const g = new Group();
  for (let i = 0; i < 6; i++) g.add(at(box(0.36, 0.08, 2.0, 0xb8904f), -1.0 + i * 0.4, 0.55, 0));
  for (const x of [-0.8, 0.8]) for (const z of [-0.6, 0.6]) {
    const b = barrel(0.26, 0.5, PAL.blue);
    g.add(at(b, x, 0.26, z));
  }
  const mast = cyl(0.05, 2.2, PAL.woodDark, 6);
  g.add(at(mast, 0, 1.65, 0));
  const sail = box(0.04, 1.3, 1.1, 0xf1e6cc);
  g.add(at(sail, 0.05, 1.9, 0));
  return g;
}

interface Site {
  index: number;
  id: StationId | null;
  root: Group;
  sign: Sprite | null;
  flag: Mesh;
  hit: Mesh;
  base: Vector3;
}

export class Island implements StageView {
  readonly scene = new Scene();
  readonly camera: CameraSpec = {
    position: [2, 33, 44],
    target: [1, 0, 2],
    fov: 42,
    minDistance: 14,
    maxDistance: 70,
    maxPolarAngle: Math.PI * 0.42,
  };
  private sea: Water;
  private sites: Site[] = [];
  private states = new Map<StationId, SiteState>();
  private people = new Map<string, { g: Group; target: Vector3; tag: Sprite; key: string }>();
  private raft: Group;
  private raftT = -1;
  private hover: Site | null = null;
  private ray = new Raycaster();
  private ndc = new Vector2();
  private downAt: { x: number; y: number } | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private cam: () => PerspectiveCamera,
    private onPick: (id: StationId) => void,
  ) {
    const s = this.scene;
    environment(s, { shadowRadius: 30, center: new Vector3(0, 0, 2), fogNear: 60, fogFar: 160 });
    s.add(terrainMesh());
    this.sea = water(220, 220, { amp: 0.08, cell: 3, opacity: 0.9 });
    this.sea.mesh.position.y = 0.02;
    s.add(this.sea.mesh);
    const r = rng(42);
    // Palms along the beach ring, bushes and rocks inland, avoiding the sites and the camp.
    const free = (x: number, z: number, rad: number) => SITES.every((p) => Math.hypot(p.x - x, p.z - z) > rad) && Math.hypot(CAMP.x - x, CAMP.z - z) > 3;
    for (let i = 0; i < 46; i++) {
      const th = r() * Math.PI * 2;
      const dd = 0.72 + r() * 0.2;
      const x = Math.cos(th) * islandRadius(th) * dd;
      const z = Math.sin(th) * islandRadius(th) * dd;
      if (!free(x, z, 4)) continue;
      const p = palm(3 + r() * 2.2, i * 7 + 1, 0.3);
      p.position.set(x, ground(x, z), z);
      p.rotation.y = r() * 6.28;
      s.add(p);
    }
    for (let i = 0; i < 60; i++) {
      const x = (r() - 0.5) * 36;
      const z = (r() - 0.5) * 36;
      const y = terrainHeight(x, z);
      if (y < 0.45 || !free(x, z, 3.5)) continue;
      const o = r() < 0.55 ? bush(0.6 + r() * 0.6, i + 100) : rock(0.4 + r() * 0.6, 0.3 + r() * 0.5, 0.4 + r() * 0.5, i + 200);
      o.position.x = x;
      o.position.z = z;
      o.position.y += y - 0.05;
      s.add(o);
    }
    // Camp in the middle: fire, logs to sit on, SOS in stones.
    const camp = new Group();
    camp.add(at(cyl(0.6, 0.15, 0x6b675f, 8), 0, 0.07, 0));
    camp.add(at(new Mesh(new IcosahedronGeometry(0.35, 0), new MeshBasicMaterial({ color: 0xffa040 })), 0, 0.35, 0));
    for (const a of [0, 2.1, 4.2]) {
      const log = cyl(0.15, 1.4, PAL.wood, 7);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = a;
      camp.add(at(log, Math.cos(a) * 1.6, 0.15, Math.sin(a) * 1.6));
    }
    camp.position.set(CAMP.x, ground(CAMP.x, CAMP.z), CAMP.z);
    s.add(camp);

    for (let i = 0; i < SITES.length; i++) {
      const p = SITES[i];
      const root = new Group();
      root.position.set(p.x, ground(p.x, p.z), p.z);
      root.rotation.y = p.face;
      s.add(root);
      const pole = cyl(0.06, 3.6, PAL.woodDark, 6);
      const fg = new BufferGeometry();
      fg.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0, -0.6, 0, 1.0, -0.3, 0, 0, 0, 0, 1.0, -0.3, 0, 0, -0.6, 0], 3));
      fg.computeVertexNormals();
      const flag = new Mesh(fg, mat(0xd0d0d0).clone());
      flag.position.set(-2.2, 3.55, -1.4);
      root.add(at(pole, -2.2, 1.8, -1.4), flag);
      const hit = new Mesh(new CylinderGeometry(3.4, 3.4, 4.5, 10), new MeshBasicMaterial({ visible: false }));
      hit.position.y = 2;
      root.add(hit);
      this.sites.push({ index: i, id: null, root, sign: null, flag, hit, base: new Vector3(p.x, ground(p.x, p.z), p.z) });
    }
    this.raft = raftModel();
    this.raft.visible = false;
    s.add(this.raft);

    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointerup", this.onUp);
  }

  dispose(): void {
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.style.cursor = "";
    disposeTree(this.scene);
  }

  /** Station ids on the five sites, with their titles for the signs. */
  setRoute(route: { id: StationId; number: number; title: string }[]): void {
    for (const site of this.sites) {
      const st = route[site.index];
      if (!st || site.id === st.id) continue;
      for (const c of [...site.root.children]) if (c.userData.vignette) site.root.remove(c);
      site.id = st.id;
      const v = vignette(st.id);
      v.userData.vignette = true;
      site.root.add(v);
      if (site.sign) {
        this.scene.remove(site.sign);
        site.sign.material.map?.dispose();
      }
      site.sign = null;
      this.paintSign(site, st.number, st.title);
    }
    this.titles = new Map(route.map((r) => [r.id, r]));
  }

  private titles = new Map<StationId, { number: number; title: string }>();

  private paintSign(site: Site, number: number, title: string): void {
    const state = (site.id && this.states.get(site.id)) ?? "locked";
    const txt = `${number} · ${title}${state === "solved" ? " ✓" : state === "locked" ? " 🔒" : ""}`;
    const bg = state === "solved" ? "rgba(40,140,60,0.92)" : state === "locked" ? "rgba(90,96,104,0.85)" : "rgba(255,252,240,0.95)";
    const fg = state === "open" ? "#1d2733" : "#ffffff";
    if (site.sign) {
      this.scene.remove(site.sign);
      site.sign.material.map?.dispose();
      site.sign.material.dispose();
    }
    const sign = label(txt, { size: 0.9, background: bg, color: fg });
    sign.position.copy(site.base).add(new Vector3(0, 5.2, 0));
    this.scene.add(sign);
    site.sign = sign;
    (site.flag.material as MeshLambertMaterial).color.setHex(state === "solved" ? 0x2fa040 : state === "open" ? 0xf08a24 : 0x9aa0a6);
  }

  setStates(states: Map<StationId, SiteState>): void {
    for (const site of this.sites) {
      if (!site.id) continue;
      const prev = this.states.get(site.id);
      const next = states.get(site.id) ?? "locked";
      if (prev === next) continue;
      this.states.set(site.id, next);
      const t = this.titles.get(site.id);
      if (t) this.paintSign(site, t.number, t.title);
    }
  }

  /** Where the camera flies before opening a station. */
  focusOf(id: StationId): { position: Vector3; target: Vector3 } | null {
    const site = this.sites.find((s) => s.id === id);
    if (!site) return null;
    const target = site.base.clone().add(new Vector3(0, 1, 0));
    return { target, position: target.clone().add(new Vector3(0, 5, 8)) };
  }

  setPresence(list: Presence[]): void {
    const seen = new Set<string>();
    const byPlace = new Map<string, Presence[]>();
    for (const p of list) {
      const key = p.at ?? "camp";
      byPlace.set(key, [...(byPlace.get(key) ?? []), p]);
    }
    for (const [place, ps] of byPlace) {
      const site = this.sites.find((s) => s.id === place);
      const center = site ? site.base.clone().add(new Vector3(2.2, 0, 1.8)) : CAMP.clone();
      ps.forEach((p, i) => {
        seen.add(p.id);
        const ang = (i / Math.max(1, ps.length)) * Math.PI * 2 + 0.4;
        const rad = site ? 0.9 : 2.3;
        const target = center.clone().add(new Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad));
        target.y = ground(target.x, target.z);
        let e = this.people.get(p.id);
        const key = `${p.name}|${p.color}`;
        if (!e || e.key !== key) {
          if (e) {
            this.scene.remove(e.g, e.tag);
            disposeTree(e.tag);
          }
          const g = person({ shirt: p.color, height: 1.6 });
          g.position.copy(target);
          const tag = label(p.name, { size: 0.75, background: "rgba(255,255,255,0.88)" });
          this.scene.add(g, tag);
          e = { g, target, tag, key };
          this.people.set(p.id, e);
        }
        e.target = target;
      });
    }
    for (const [id, e] of this.people)
      if (!seen.has(id)) {
        this.scene.remove(e.g, e.tag);
        disposeTree(e.tag);
        this.people.delete(id);
      }
  }

  /** Start (or show finished) the escape: the raft sails out to sea. */
  setEscaped(escaped: boolean): void {
    if (escaped && this.raftT < 0) {
      this.raftT = 0;
      this.raft.visible = true;
    } else if (!escaped) {
      this.raftT = -1;
      this.raft.visible = false;
    }
  }

  update(dt: number, time: number): void {
    this.sea.update(time);
    for (const e of this.people.values()) {
      const d = e.target.clone().sub(e.g.position);
      const len = d.length();
      if (len > 0.02) {
        const step = Math.min(len, dt * 3.5);
        e.g.position.addScaledVector(d.divideScalar(len), step);
        e.g.rotation.y = Math.atan2(-d.z, d.x);
        e.g.position.y = ground(e.g.position.x, e.g.position.z) + Math.abs(Math.sin(time * 10)) * 0.06;
      }
      e.tag.position.copy(e.g.position).add(new Vector3(0, 2.3, 0));
    }
    if (this.raftT >= 0) {
      this.raftT += dt;
      const start = SITES[4];
      const x = start.x + 1.5 + this.raftT * 1.4;
      this.raft.position.set(x, Math.sin(time * 2) * 0.08, start.z + 2 + this.raftT * 0.6);
      this.raft.rotation.z = Math.sin(time * 1.6) * 0.05;
    }
    for (const site of this.sites) {
      if (!site.sign) continue;
      const k = site === this.hover ? 1.15 : 1;
      const base = site.sign.userData.base ?? (site.sign.userData.base = site.sign.scale.clone());
      site.sign.scale.lerp(base.clone().multiplyScalar(k), Math.min(1, dt * 10));
      site.sign.position.y = site.base.y + 5.2 + Math.sin(time * 1.5 + site.index) * 0.12;
      site.flag.rotation.y = Math.sin(time * 3 + site.index) * 0.25;
    }
  }

  // ---------- picking ----------

  private pick(e: PointerEvent): Site | null {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam());
    let best: Site | null = null;
    let bestD = Infinity;
    for (const s of this.sites) {
      if (!s.id) continue;
      const hits = this.ray.intersectObject(s.hit, false);
      const signHit = s.sign ? this.ray.intersectObject(s.sign, false) : [];
      const d = Math.min(hits[0]?.distance ?? Infinity, signHit[0]?.distance ?? Infinity);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private onMove = (e: PointerEvent) => {
    this.hover = this.pick(e);
    this.canvas.style.cursor = this.hover ? "pointer" : "";
  };

  private onDown = (e: PointerEvent) => {
    this.downAt = { x: e.clientX, y: e.clientY };
  };

  private onUp = (e: PointerEvent) => {
    const d = this.downAt;
    this.downAt = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // a drag rotated the camera
    const s = this.pick(e);
    if (s?.id) this.onPick(s.id);
  };
}
