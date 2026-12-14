// Low-poly building kit shared by the island and every station scene.
// Look: flat-shaded MeshLambert, few segments, per-piece vertex colours for natural props (rocks, sand, foliage),
// hemisphere + sun lighting with soft shadows, ACES tone mapping (stage.ts). World units are metres, y up.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
  type ColorRepresentation,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// ---------- randomness ----------

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(y * 89) | 0, 668265263) ^ Math.imul(Math.round(z * 83) | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- palette ----------

export const PAL = {
  sand: 0xf3dfa8,
  sandDark: 0xe2c98a,
  wetSand: 0xd9c08a,
  sea: 0x2b9fd0,
  seaDeep: 0x1d6fa8,
  sky: 0x9fd4f5,
  rock: 0x8d8478,
  rockDark: 0x6f675e,
  wood: 0x8c5a2e,
  woodLight: 0xc49a62,
  woodDark: 0x6b4423,
  leaf: 0x3f9a3a,
  leafLight: 0x62b84a,
  grass: 0x6fb64a,
  trunk: 0x8c6a45,
  metal: 0x9aa3ad,
  metalDark: 0x5d646c,
  rope: 0xe6cf8d,
  orange: 0xf08a24,
  red: 0xd84a3a,
  blue: 0x3d7fd6,
  green: 0x2f9a3a,
  purple: 0x8f45ad,
  white: 0xf4f4ef,
  skin: 0xf2c9a0,
} as const;

// ---------- materials ----------

const matCache = new Map<string, MeshLambertMaterial>();

export interface MatOptions {
  opacity?: number;
  emissive?: ColorRepresentation;
  emissiveIntensity?: number;
  vertexColors?: boolean;
  smooth?: boolean;
}

/** Shared flat-shaded Lambert material (cached by colour + options; do not mutate the returned material). */
export function mat(color: ColorRepresentation, o: MatOptions = {}): MeshLambertMaterial {
  const c = new Color(color);
  const key = `${c.getHexString()}|${o.opacity ?? 1}|${o.emissive ?? ""}|${o.emissiveIntensity ?? ""}|${o.vertexColors ? 1 : 0}|${o.smooth ? 1 : 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new MeshLambertMaterial({
      color: c,
      flatShading: !o.smooth,
      vertexColors: !!o.vertexColors,
      transparent: (o.opacity ?? 1) < 1,
      opacity: o.opacity ?? 1,
      depthWrite: (o.opacity ?? 1) >= 1,
    });
    if (o.emissive !== undefined) {
      m.emissive = new Color(o.emissive);
      m.emissiveIntensity = o.emissiveIntensity ?? 1;
    }
    matCache.set(key, m);
  }
  return m;
}

/** Own (mutable) material, e.g. for a crate that changes colour when wet. */
export function ownMat(color: ColorRepresentation, o: MatOptions = {}): MeshLambertMaterial {
  return mat(color, o).clone();
}

function shadowed<T extends Object3D>(o: T, cast = true, receive = true): T {
  o.traverse((c) => {
    if ((c as Mesh).isMesh) {
      c.castShadow = cast;
      c.receiveShadow = receive;
    }
  });
  return o;
}

// ---------- primitives ----------

/** Set position and return the object (for terse scene building: `scene.add(at(box(…), x, y, z))`). */
export function at<T extends Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

type MatLike = ColorRepresentation | MeshLambertMaterial;
const asMat = (m: MatLike) => (m instanceof MeshLambertMaterial ? m : mat(m));

/** Box centred at the origin. */
export function box(w: number, h: number, d: number, m: MatLike): Mesh {
  return shadowed(new Mesh(new BoxGeometry(w, h, d), asMat(m)));
}

/** Upright cylinder centred at the origin (`rTop` defaults to `r`). */
export function cyl(r: number, h: number, m: MatLike, seg = 8, rTop = r): Mesh {
  return shadowed(new Mesh(new CylinderGeometry(rTop, r, h, seg), asMat(m)));
}

const UP = new Vector3(0, 1, 0);
const tmpV = new Vector3();
const tmpQ = new Quaternion();

/** Place an upright unit-height object (geometry spanning y −0.5..0.5) so it spans a → b; radius scale stays. */
export function alignBetween(o: Object3D, a: Vector3, b: Vector3): void {
  tmpV.subVectors(b, a);
  const len = tmpV.length();
  o.position.copy(a).addScaledVector(tmpV, 0.5);
  if (len < 1e-6) {
    o.scale.y = 1e-6;
    return;
  }
  tmpQ.setFromUnitVectors(UP, tmpV.divideScalar(len));
  o.quaternion.copy(tmpQ);
  o.scale.y = len;
}

/** Rod / rope / bar from a to b (unit-height cylinder stretched by alignBetween; call again to move it). */
export function rod(a: Vector3, b: Vector3, r: number, m: MatLike, seg = 6): Mesh {
  const mesh = shadowed(new Mesh(new CylinderGeometry(r, r, 1, seg), asMat(m)));
  alignBetween(mesh, a, b);
  return mesh;
}

/** Low-poly ball (icosahedron). */
export function ball(r: number, m: MatLike, detail = 1): Mesh {
  return shadowed(new Mesh(new IcosahedronGeometry(r, detail), asMat(m)));
}

// ---------- natural props ----------

function paint(geo: BufferGeometry, color: ColorRepresentation, jitter = 0.06, seed = 1): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute("uv");
  const pos = g.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  const base = new Color(color);
  const c = new Color();
  // One shade per triangle for the faceted look.
  for (let i = 0; i < pos.count; i += 3) {
    const k = 1 + (hash3(pos.getX(i) + seed, pos.getY(i), pos.getZ(i)) - 0.5) * 2 * jitter;
    c.copy(base).multiplyScalar(k);
    for (let j = 0; j < 3 && i + j < pos.count; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return g;
}

function jitterGeo(geo: BufferGeometry, rough: number, seed: number): BufferGeometry {
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const k = 1 + (hash3(x + seed, y, z) - 0.5) * 2 * rough;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  return geo;
}

/** Faceted rock of the given half-extents, sitting on y = 0 (its centre at y = sy * 0.8 by default). */
export function rock(sx: number, sy: number, sz: number, seed: number, color: ColorRepresentation = PAL.rock, detail = 0): Mesh {
  const g = jitterGeo(new DodecahedronGeometry(1, detail), 0.18, seed);
  g.scale(sx, sy, sz);
  const r = rng(seed);
  g.rotateY(r() * Math.PI * 2);
  const m = shadowed(new Mesh(paint(g, color, 0.08, seed), mat(0xffffff, { vertexColors: true })));
  m.geometry.computeVertexNormals();
  m.position.y = sy * 0.55;
  return m;
}

/** Merge many small meshes (pebbles, debris) into one vertex-coloured mesh. */
function mergeColoured(parts: BufferGeometry[]): Mesh {
  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return shadowed(new Mesh(merged, mat(0xffffff, { vertexColors: true })), false, true);
}

/** Scatter `n` pebbles in the rectangle, skipping points where `avoid(x, z)` is true. */
export function pebbles(seed: number, n: number, x0: number, x1: number, z0: number, z1: number, avoid?: (x: number, z: number) => boolean): Mesh {
  const r = rng(seed);
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < n * 3 && parts.length < n; i++) {
    const x = x0 + (x1 - x0) * r();
    const z = z0 + (z1 - z0) * r();
    if (avoid?.(x, z)) continue;
    const s = 0.03 + 0.07 * r();
    const g = new IcosahedronGeometry(1, 0);
    g.scale(s * (0.8 + 0.5 * r()), s * 0.55, s * (0.8 + 0.5 * r()));
    g.rotateY(r() * 6.28);
    g.translate(x, s * 0.25, z);
    const shade = 0.45 + 0.35 * r();
    parts.push(paint(g, new Color(shade, shade * 0.96, shade * 0.9), 0.04, i));
  }
  return mergeColoured(parts);
}

/** Palm tree with a curved segmented trunk; `lean` tilts towards +x. Base at the origin. */
export function palm(height: number, seed: number, lean = 0.25): Group {
  const r = rng(seed);
  const g = new Group();
  const segs = 6;
  const pts: Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(new Vector3(lean * height * 0.35 * t * t, height * t, 0));
  }
  const trunkParts: BufferGeometry[] = [];
  for (let i = 0; i < segs; i++) {
    const a = pts[i],
      b = pts[i + 1];
    const rad = 0.13 * (1 - (i / segs) * 0.45);
    const geo = new CylinderGeometry(rad * 0.85, rad, b.distanceTo(a) * 1.02, 6);
    const o = new Object3D();
    alignBetween(o, a, b);
    o.scale.y = 1;
    o.updateMatrix();
    geo.applyMatrix4(o.matrix);
    trunkParts.push(paint(geo, i % 2 ? PAL.trunk : 0x7a5a38, 0.05, seed + i));
  }
  const trunk = mergeColoured(trunkParts);
  trunk.castShadow = true;
  g.add(trunk);
  const top = pts[segs];
  // Fronds: a drooping strip of 3 quads, thin, two-sided by doubling.
  const frondGeo: BufferGeometry[] = [];
  const nFronds = 7;
  for (let k = 0; k < nFronds; k++) {
    const ang = (k / nFronds) * Math.PI * 2 + r() * 0.4;
    const len = 1.3 + 0.4 * r();
    const verts: number[] = [];
    const steps = 4;
    const spine: Vector3[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      spine.push(new Vector3(Math.cos(ang) * len * t, 0.25 * t - 0.75 * t * t * len * 0.6, Math.sin(ang) * len * t));
    }
    const side = new Vector3(-Math.sin(ang), 0, Math.cos(ang));
    for (let s = 0; s < steps; s++) {
      const w0 = 0.22 * Math.sin(Math.PI * (s / steps) * 0.9 + 0.15);
      const w1 = 0.22 * Math.sin(Math.PI * ((s + 1) / steps) * 0.9 + 0.15);
      const a = spine[s],
        b = spine[s + 1];
      const a1 = a.clone().addScaledVector(side, w0),
        a2 = a.clone().addScaledVector(side, -w0);
      const b1 = b.clone().addScaledVector(side, w1),
        b2 = b.clone().addScaledVector(side, -w1);
      // Slight V fold along the spine.
      const fold = new Vector3(0, 0.05, 0);
      const am = a.clone().add(fold),
        bm = b.clone().add(fold);
      for (const tri of [
        [a1, am, b1],
        [am, bm, b1],
        [am, a2, bm],
        [a2, b2, bm],
      ]) {
        for (const v of tri) verts.push(v.x, v.y, v.z);
        for (const v of [tri[0], tri[2], tri[1]]) verts.push(v.x, v.y, v.z);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(verts, 3));
    geo.translate(top.x, top.y, top.z);
    frondGeo.push(paint(geo, k % 2 ? PAL.leaf : PAL.leafLight, 0.08, seed + k));
  }
  const fronds = mergeColoured(frondGeo);
  fronds.castShadow = true;
  g.add(fronds);
  for (let k = 0; k < 3; k++) {
    const c = ball(0.09, 0x6b4a2a, 0);
    c.position.set(top.x + Math.cos(k * 2.1) * 0.12, top.y - 0.1, top.z + Math.sin(k * 2.1) * 0.12);
    g.add(c);
  }
  return g;
}

/** Bush: a clump of faceted icosahedra. */
export function bush(size: number, seed: number, color: ColorRepresentation = PAL.leaf): Mesh {
  const r = rng(seed);
  const parts: BufferGeometry[] = [];
  const n = 4 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const s = size * (0.45 + 0.35 * r());
    const g = jitterGeo(new IcosahedronGeometry(1, 0), 0.2, seed + i);
    g.scale(s, s * 0.85, s);
    g.translate((r() - 0.5) * size, s * 0.6, (r() - 0.5) * size);
    parts.push(paint(g, new Color(color).offsetHSL(0, 0, (r() - 0.5) * 0.08), 0.08, seed + i));
  }
  const m = mergeColoured(parts);
  m.castShadow = true;
  return m;
}

// ---------- ground and water ----------

/** Sand ground (w × d) with gentle bumps and faceted colour; top at y ≈ 0. `flat` keeps a flat rectangle around (cx, cz). */
export function sandGround(w: number, d: number, seed = 1, color: ColorRepresentation = PAL.sand, bump = 0.04): Mesh {
  const seg = Math.max(4, Math.round(Math.max(w, d) / 1.5));
  const g = new PlaneGeometry(w, d, seg, Math.max(4, Math.round((seg * d) / w)));
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const edge = Math.abs(x) > w / 2 - 0.01 || Math.abs(z) > d / 2 - 0.01;
    pos.setY(i, edge ? -0.02 : (hash3(x, seed, z) - 0.5) * bump - 0.01);
  }
  const m = new Mesh(paint(g, color, 0.035, seed), mat(0xffffff, { vertexColors: true }));
  m.geometry.computeVertexNormals();
  m.receiveShadow = true;
  return m;
}

export interface Water {
  mesh: Mesh;
  update(t: number): void;
}

/** Animated low-poly water plane (w × d) at y = 0. */
export function water(w: number, d: number, opts: { color?: ColorRepresentation; opacity?: number; amp?: number; cell?: number } = {}): Water {
  const cell = opts.cell ?? 1.2;
  const g = new PlaneGeometry(w, d, Math.max(2, Math.round(w / cell)), Math.max(2, Math.round(d / cell)));
  g.rotateX(-Math.PI / 2);
  const flat = g.toNonIndexed();
  const pos = flat.getAttribute("position") as BufferAttribute;
  const base = Float32Array.from(pos.array as Float32Array);
  const amp = opts.amp ?? 0.05;
  const material = new MeshLambertMaterial({
    color: opts.color ?? PAL.sea,
    flatShading: true,
    transparent: (opts.opacity ?? 0.88) < 1,
    opacity: opts.opacity ?? 0.88,
  });
  const mesh = new Mesh(flat, material);
  mesh.receiveShadow = true;
  return {
    mesh,
    update(t: number) {
      const arr = pos.array as Float32Array;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3],
          z = base[i * 3 + 2];
        arr[i * 3 + 1] = amp * (Math.sin(x * 0.9 + t * 1.3) + Math.sin(z * 1.1 - t * 1.1) + 0.5 * Math.sin((x + z) * 1.7 + t * 2.1));
      }
      pos.needsUpdate = true;
      flat.computeVertexNormals();
    },
  };
}

// ---------- environment ----------

export interface EnvOptions {
  /** Half-size of the area the sun's shadow map covers, centred at `center`. */
  shadowRadius?: number;
  center?: Vector3;
  fogNear?: number;
  fogFar?: number;
  sky?: ColorRepresentation;
}

/** Sky colour, fog, hemisphere light and a shadow-casting sun. */
export function environment(scene: Scene, o: EnvOptions = {}): DirectionalLight {
  const sky = new Color(o.sky ?? PAL.sky);
  scene.background = sky;
  scene.fog = new Fog(sky, o.fogNear ?? 30, o.fogFar ?? 90);
  scene.add(new HemisphereLight(0xe8f4ff, 0xc9b48a, 1.35));
  const sun = new DirectionalLight(0xfff1d6, 2.4);
  const center = o.center ?? new Vector3();
  const r = o.shadowRadius ?? 8;
  sun.position.copy(center).add(new Vector3(-0.45, 1, 0.55).normalize().multiplyScalar(40));
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const cam = sun.shadow.camera;
  cam.left = -r;
  cam.right = r;
  cam.top = r;
  cam.bottom = -r;
  cam.near = 1;
  cam.far = 90;
  scene.add(sun, sun.target);
  return sun;
}

/** Standard station backdrop: sand ground, sea behind (−z), a few palms and pebbles. Returns the water for animation. */
export function beach(scene: Scene, o: { seed?: number; seaZ?: number; width?: number; palms?: [number, number, number][] } = {}): Water {
  const seed = o.seed ?? 7;
  const seaZ = o.seaZ ?? -6;
  const width = o.width ?? 60;
  const sand = sandGround(width, 30, seed);
  sand.position.set(0, 0, seaZ + 15);
  scene.add(sand);
  const sea = water(width * 2, 60, { amp: 0.05 });
  sea.mesh.position.set(0, -0.12, seaZ - 30 + 0.5);
  scene.add(sea.mesh);
  for (const [x, z, h] of o.palms ?? []) {
    const p = palm(h, Math.round(x * 13 + z * 7 + seed), 0.3);
    p.position.set(x, 0, z);
    p.rotation.y = hash3(x, z, seed) * 6.28;
    scene.add(p);
  }
  return sea;
}

// ---------- props ----------

/** Wooden crate (w × h × d) standing on y = 0, with darker bands. */
export function crate(w: number, h: number, d: number, color: ColorRepresentation = PAL.wood): Group {
  const g = new Group();
  const body = box(w, h, d, color);
  body.position.y = h / 2;
  g.add(body);
  const band = mat(new Color(color).multiplyScalar(0.7));
  for (const y of [0.12, 0.88]) {
    const b = box(w + 0.02, Math.min(0.05, h * 0.14), d + 0.02, band);
    b.position.y = h * y;
    g.add(b);
  }
  const plank = box(w + 0.015, h * 0.07, d + 0.015, band);
  plank.position.y = h * 0.5;
  g.add(plank);
  return g;
}

/** Barrel lying along z (or upright) with two hoops. Origin at its centre. */
export function barrel(r: number, len: number, color: ColorRepresentation = PAL.blue, upright = false): Group {
  const g = new Group();
  const body = cyl(r, len, color, 10, r);
  g.add(body);
  for (const t of [-0.3, 0.3]) {
    const hoop = cyl(r * 1.05, len * 0.06, 0x3a3f45, 10);
    hoop.position.y = len * t;
    g.add(hoop);
  }
  if (!upright) g.rotation.x = Math.PI / 2;
  return g;
}

export interface PersonOptions {
  shirt?: ColorRepresentation;
  pants?: ColorRepresentation;
  height?: number;
  /** Arms raised forward (pushing/pulling pose). */
  reach?: boolean;
}

/** Castaway figure, feet at the origin, facing +x. Total height ≈ 1.7 × (height / 1.7). */
export function person(o: PersonOptions = {}): Group {
  const s = (o.height ?? 1.7) / 1.7;
  const g = new Group();
  const shirt = o.shirt ?? PAL.orange;
  const pants = o.pants ?? 0x3b4f73;
  for (const z of [-0.09, 0.09]) {
    const leg = cyl(0.07, 0.8, pants, 6, 0.06);
    leg.position.set(0, 0.4, z);
    g.add(leg);
  }
  const body = cyl(0.19, 0.62, shirt, 7, 0.16);
  body.position.y = 1.1;
  g.add(body);
  const head = ball(0.13, PAL.skin, 1);
  head.position.y = 1.55;
  g.add(head);
  const hair = ball(0.135, 0x4a3020, 0);
  hair.scale.set(1, 0.6, 1);
  hair.position.set(-0.02, 1.62, 0);
  g.add(hair);
  for (const z of [-0.24, 0.24]) {
    const a = new Vector3(0, 1.35, z * 0.9);
    const b = o.reach ? new Vector3(0.45, 1.25, z * 0.55) : new Vector3(0.02, 0.85, z);
    g.add(rod(a, b, 0.05, shirt, 5));
    const hand = ball(0.055, PAL.skin, 0);
    hand.position.copy(b);
    g.add(hand);
  }
  g.scale.setScalar(s);
  return g;
}

// ---------- annotation ----------

/** Force arrow: shaft + cone. `set(from, vector)` places it; the vector's length is the drawn length. */
export class Arrow extends Group {
  private shaft: Mesh;
  private head: Mesh;
  constructor(
    color: ColorRepresentation,
    private shaftR = 0.035,
  ) {
    super();
    const m = mat(color, { emissive: color, emissiveIntensity: 0.25 });
    this.shaft = new Mesh(new CylinderGeometry(shaftR, shaftR, 1, 6), m);
    this.head = new Mesh(new ConeGeometry(shaftR * 2.6, 1, 8), m);
    this.add(this.shaft, this.head);
  }
  set(from: Vector3, vec: Vector3): this {
    const len = vec.length();
    this.visible = len > 1e-4;
    if (!this.visible) return this;
    const headLen = Math.min(len * 0.45, this.shaftR * 6);
    const dir = vec.clone().divideScalar(len);
    const shaftEnd = from.clone().addScaledVector(dir, len - headLen);
    alignBetween(this.shaft, from, shaftEnd);
    alignBetween(this.head, shaftEnd, from.clone().add(vec));
    this.shaft.scale.x = this.shaft.scale.z = 1;
    return this;
  }
}

export interface LabelOptions {
  /** World height of one text line. */
  size?: number;
  color?: string;
  background?: string | null;
  bold?: boolean;
}

/** Camera-facing text sprite. Supports one level of subscript via "_{…}" (e.g. "F_{g}"). */
export function label(text: string, o: LabelOptions = {}): Sprite {
  const px = 64;
  const font = `${o.bold === false ? "" : "600 "}${px}px "Exo 2", system-ui, sans-serif`;
  const subFont = `${o.bold === false ? "" : "600 "}${Math.round(px * 0.65)}px "Exo 2", system-ui, sans-serif`;
  const runs: { t: string; sub: boolean }[] = [];
  text.replace(/_\{([^}]*)\}|([^_]+|_)/g, (_m, sub: string | undefined, plain: string | undefined) => {
    runs.push(sub !== undefined ? { t: sub, sub: true } : { t: plain ?? "", sub: false });
    return "";
  });
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  let w = 0;
  for (const r of runs) {
    ctx.font = r.sub ? subFont : font;
    w += ctx.measureText(r.t).width;
  }
  const pad = o.background === null ? 4 : 18;
  canvas.width = Math.ceil(w + pad * 2);
  canvas.height = Math.ceil(px * 1.45);
  if (o.background !== null) {
    ctx.fillStyle = o.background ?? "rgba(255,255,255,0.82)";
    const r = 18;
    ctx.beginPath();
    ctx.roundRect(0, 0, canvas.width, canvas.height, r);
    ctx.fill();
  }
  ctx.fillStyle = o.color ?? "#1d2733";
  ctx.textBaseline = "middle";
  let x = pad;
  for (const r of runs) {
    ctx.font = r.sub ? subFont : font;
    ctx.fillText(r.t, x, canvas.height / 2 + (r.sub ? px * 0.22 : 0));
    x += ctx.measureText(r.t).width;
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  const sprite = new Sprite(new SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false }));
  const h = o.size ?? 0.25;
  sprite.scale.set((h * canvas.width) / canvas.height, h, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** Dispose geometries, own materials and textures under `root` (shared cached materials are kept). */
export function disposeTree(root: Object3D): void {
  const shared = new Set<unknown>(matCache.values());
  root.traverse((o) => {
    const m = o as Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mt of mats) {
      if (shared.has(mt)) continue;
      const map = (mt as SpriteMaterial).map;
      if (map) map.dispose();
      mt.dispose();
    }
  });
}

export { Vector3, Group, Matrix4, Color };
