// Low-poly models of the inventory items with a short show-off animation each ("what the item is"), for the item
// popup and the inventory pictures. A model stands on y = 0, about 1.4 m wide; `anim(t)` poses it t seconds into the
// show (it settles after ~3.5 s into a gentle idle loop, so a large t gives the final pose for a still picture).
import { CircleGeometry, Group, Mesh, MeshLambertMaterial, TorusGeometry, type Object3D } from "three";
import { PAL, at, ball, barrel, box, crate, cyl, mat, ownMat, rock } from "./kit";

export interface ItemModel {
  root: Group;
  anim(t: number): void;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
/** Overshooting ease (things that pop out). */
const easeBack = (x: number) => {
  const k = clamp01(x);
  const c = 1.9;
  return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
};
/** 0..1 of the interval [a, b]. */
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

/** Item drops in from above with a small bounce. */
function dropIn(o: Object3D, t: number, baseY = 0): void {
  const k = span(t, 0, 0.55);
  o.position.y = baseY + (1 - easeBack(k)) * 1.2;
  o.scale.setScalar(0.6 + 0.4 * easeOut(k));
}

export function itemModel(id: string): ItemModel {
  switch (id) {
    case "denik":
      return journalBook();
    case "paka":
      return supplies();
    case "hydraulika":
      return radio();
    case "barely":
      return waterBarrel();
    case "pristresek":
    case "stavba":
      return shelter();
    case "kladky":
      return emergencyCrate();
    case "vor":
      return raft();
    default:
      return { root: new Group(), anim: () => undefined };
  }
}

// ---------- field journal: the book opens and pages flip ----------

function journalBook(): ItemModel {
  const root = new Group();
  const book = new Group();
  root.add(book);
  const cover = 0x7a3f1f;
  book.add(at(box(1, 0.06, 1.3, cover), 0.5, 0.03, 0));
  book.add(at(box(0.94, 0.1, 1.22, PAL.white), 0.48, 0.08, 0));
  // writing on the right page
  const ink = mat(0x6b5a47);
  for (let i = 0; i < 6; i++) book.add(at(box(i === 0 ? 0.45 : 0.7 - (i % 3) * 0.1, 0.005, 0.03, ink), 0.45, 0.133, -0.42 + i * 0.16));
  const check = mat(0x2f9a3a);
  book.add(at(box(0.08, 0.006, 0.08, check), 0.12, 0.134, -0.42 + 5 * 0.16));
  // left half on a hinge at the spine
  const hinge = new Group();
  hinge.position.y = 0.12;
  hinge.add(at(box(1, 0.06, 1.3, cover), -0.5, -0.09, 0));
  hinge.add(at(box(0.94, 0.1, 1.22, PAL.white), -0.48, -0.03, 0));
  hinge.add(at(box(0.36, 0.005, 0.36, mat(0xe8603c)), -0.48, 0.022, -0.2));
  book.add(hinge);
  // a ribbon bookmark
  book.add(at(box(0.05, 0.01, 0.5, PAL.red), 0.02, 0.14, 0.75));
  // pages that flip from right to left
  const pages: Group[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new Group();
    p.position.y = 0.135 + i * 0.004;
    p.add(at(box(0.92, 0.008, 1.18, 0xfbf4e0), 0.46, 0, 0));
    book.add(p);
    pages.push(p);
  }
  book.rotation.x = 0.35;
  return {
    root,
    anim(t) {
      dropIn(book, t, 0.1);
      const open = easeOut(span(t, 0.6, 1.4));
      hinge.rotation.z = -Math.PI * (1 - open);
      pages.forEach((p, i) => {
        const k = easeOut(span(t, 1.5 + i * 0.55, 2.1 + i * 0.55));
        p.rotation.z = Math.PI * k;
        p.visible = open > 0.95;
      });
      book.rotation.y = 0.25 * Math.sin(t * 0.6);
    },
  };
}

// ---------- supplies: the crate opens, food, first aid and tools jump out ----------

/** Crate with a lid hinged at the back edge; returns the lid hinge. */
function openCrate(w: number, h: number, d: number, color: number): { g: Group; lid: Group } {
  const g = new Group();
  g.add(crate(w, h, d, color));
  const lid = new Group();
  lid.position.set(0, h, -d / 2);
  lid.add(at(box(w + 0.06, 0.08, d + 0.06, color), 0, 0.04, d / 2));
  g.add(lid);
  return { g, lid };
}

function popItems(items: Object3D[], spots: [number, number, number][], t: number, t0: number): void {
  items.forEach((o, i) => {
    const k = easeBack(span(t, t0 + i * 0.25, t0 + i * 0.25 + 0.5));
    const [x, y, z] = spots[i];
    o.position.set(x * k, 0.3 + (y - 0.3) * k, z * k);
    o.scale.setScalar(Math.max(0.001, clamp01(k * 1.4) * 1.55));
    o.rotation.y = 0.5 * Math.sin(t * 1.2 + i);
  });
}

function supplies(): ItemModel {
  const root = new Group();
  const { g, lid } = openCrate(1.1, 0.55, 0.75, PAL.wood);
  root.add(g);
  const can = new Group();
  can.add(cyl(0.12, 0.26, PAL.red, 12));
  can.add(at(cyl(0.123, 0.1, PAL.white, 12), 0, 0, 0));
  const biscuits = at(box(0.3, 0.2, 0.08, 0xf2c94c), 0, 0, 0);
  const aid = new Group();
  aid.add(box(0.32, 0.22, 0.14, PAL.white));
  aid.add(at(box(0.16, 0.05, 0.005, PAL.red), 0, 0, 0.072));
  aid.add(at(box(0.05, 0.16, 0.005, PAL.red), 0, 0, 0.072));
  const wrench = new Group();
  wrench.add(box(0.06, 0.42, 0.04, PAL.metal));
  wrench.add(at(box(0.16, 0.08, 0.04, PAL.metal), 0, 0.22, 0));
  wrench.add(at(box(0.05, 0.06, 0.05, PAL.metalDark), 0, 0.26, 0));
  wrench.rotation.z = 0.5;
  const items = [can, biscuits, aid, wrench];
  root.add(...items);
  // face the camera of the popup and of the pictures
  root.rotation.y = 0.45;
  const spots: [number, number, number][] = [
    [-0.66, 0.9, 0.5],
    [-0.22, 1.08, 0.55],
    [0.22, 1.08, 0.55],
    [0.66, 0.9, 0.5],
  ];
  return {
    root,
    anim(t) {
      dropIn(g, t);
      lid.rotation.x = -2.5 * easeBack(span(t, 0.7, 1.2));
      popItems(items, spots, t, 1.1);
      for (const [i, o] of items.entries()) if (t > 3) o.position.y += 0.04 * Math.sin(t * 2 + i);
    },
  };
}

// ---------- radio: the light blinks and dies, a dead battery shows up ----------

function radio(): ItemModel {
  const root = new Group();
  const r = new Group();
  r.add(at(box(0.9, 0.5, 0.42, 0x33522e), 0, 0.25, 0));
  r.add(at(box(0.36, 0.3, 0.02, 0x1a1a1a), -0.2, 0.25, 0.22));
  for (let i = 0; i < 4; i++) r.add(at(box(0.3, 0.025, 0.025, 0x3a3a3a), -0.2, 0.15 + i * 0.065, 0.235));
  r.add(at(box(0.3, 0.12, 0.02, 0x9fd8a0), 0.22, 0.37, 0.22));
  for (const x of [0.12, 0.32]) {
    const k = cyl(0.05, 0.05, 0x1a1a1a, 10);
    k.rotation.x = Math.PI / 2;
    r.add(at(k, x, 0.16, 0.235));
  }
  r.add(at(cyl(0.02, 0.8, PAL.metalDark, 6), 0.36, 0.85, -0.12));
  r.add(at(ball(0.04, PAL.metalDark), 0.36, 1.26, -0.12));
  r.add(at(box(0.7, 0.05, 0.05, 0x1a1a1a), 0, 0.53, 0));
  const ledMat = ownMat(0x2a2a2a);
  r.add(at(ball(0.045, ledMat), 0.36, 0.46, 0.2));
  root.add(r);
  // dead battery next to it
  const bat = new Group();
  bat.add(at(box(0.26, 0.46, 0.18, 0x2c2c2c), 0, 0.23, 0));
  bat.add(at(box(0.1, 0.05, 0.08, PAL.metal), 0, 0.485, 0));
  const fillMat = ownMat(PAL.red, { emissive: PAL.red, emissiveIntensity: 0.6 });
  bat.add(at(box(0.2, 0.06, 0.005, fillMat), 0, 0.07, 0.092));
  for (let i = 1; i < 4; i++) bat.add(at(box(0.2, 0.06, 0.005, 0x4a4a4a), 0, 0.07 + i * 0.1, 0.092));
  bat.position.set(0.85, 0, 0.1);
  root.add(bat);
  root.position.x = -0.2;
  return {
    root,
    anim(t) {
      dropIn(r, t);
      // two green blinks, a flicker and then dark
      const on = (t > 1.0 && t < 1.25) || (t > 1.55 && t < 1.8) || (t > 2.1 && t < 2.16);
      ledMat.color.setHex(on ? 0x4dff4d : t > 2.2 ? 0x3a2020 : 0x2a2a2a);
      ledMat.emissive.setHex(on ? 0x33ff33 : 0x000000);
      const k = easeBack(span(t, 2.5, 3.0));
      bat.scale.setScalar(Math.max(0.001, k));
      bat.rotation.y = -0.4 + 0.2 * Math.sin(t * 1.5);
      fillMat.emissiveIntensity = t > 3 ? 0.3 + 0.5 * (Math.sin(t * 6) > 0 ? 1 : 0) : 0.6;
    },
  };
}

// ---------- barrel of water on a rock, the tide below cannot reach it ----------

function waterDisc(r: number, color = PAL.sea, opacity = 0.85): Mesh {
  const m = new Mesh(new CircleGeometry(r, 28), new MeshLambertMaterial({ color, transparent: true, opacity }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

function waterBarrel(): ItemModel {
  const root = new Group();
  root.add(at(rock(0.9, 0.7, 0.8, 7), 0, 0.2, 0));
  const b = barrel(0.28, 0.75, PAL.blue, true);
  const bw = new Group();
  b.position.y = 0.375;
  bw.add(b);
  bw.add(at(cyl(0.12, 0.02, PAL.white, 10), 0, 0.76, 0));
  root.add(bw);
  const sea = waterDisc(1.6);
  root.add(sea);
  const drops: Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const d = ball(0.05, mat(0xbfe8ff, { opacity: 0.9 }));
    root.add(d);
    drops.push(d);
  }
  return {
    root,
    anim(t) {
      dropIn(bw, t, 0.55);
      // the tide rises, splashes against the rock and falls back
      const tide = 0.05 + 0.3 * (0.5 - 0.5 * Math.cos(Math.max(0, t - 0.6) * 1.6));
      sea.position.y = tide;
      drops.forEach((d, i) => {
        const ph = (t * 1.6 + i / drops.length) % 1;
        const a = (i / drops.length) * Math.PI * 2;
        d.position.set(Math.cos(a) * (0.55 + 0.25 * ph), tide + 0.45 * Math.sin(ph * Math.PI), Math.sin(a) * (0.5 + 0.25 * ph));
        d.visible = t > 0.8 && tide > 0.2;
      });
    },
  };
}

// ---------- shelter: rain falls, the things under the roof stay dry ----------

function shelter(): ItemModel {
  const root = new Group();
  root.add(at(cyl(1.1, 0.06, PAL.sand, 20), 0, 0.03, 0));
  const hut = new Group();
  for (const x of [-0.6, 0.6]) for (const z of [-0.45, 0.45]) hut.add(at(cyl(0.035, 0.9, PAL.trunk, 6), x, 0.45, z));
  for (const s of [-1, 1]) {
    const roof = box(0.78, 0.04, 1.15, PAL.leaf);
    roof.position.set(s * 0.33, 1.05, 0);
    roof.rotation.z = -s * 0.55;
    hut.add(roof);
  }
  const ridge = at(cyl(0.03, 1.2, PAL.trunk, 6), 0, 1.25, 0);
  ridge.rotation.x = Math.PI / 2;
  hut.add(ridge);
  hut.add(at(crate(0.4, 0.3, 0.3, PAL.wood), -0.15, 0.06, 0));
  hut.add(at(box(0.24, 0.16, 0.14, 0x33522e), 0.25, 0.14, 0.05));
  root.add(hut);
  const rain: Mesh[] = [];
  const rm = mat(0x9fd0ff, { opacity: 0.8 });
  for (let i = 0; i < 46; i++) {
    const d = box(0.012, 0.16, 0.012, rm);
    root.add(d);
    rain.push(d);
  }
  return {
    root,
    anim(t) {
      dropIn(hut, t);
      rain.forEach((d, i) => {
        const x = ((i * 0.618) % 1) * 2.2 - 1.1;
        const z = ((i * 0.377) % 1) * 1.6 - 0.8;
        // drops end on the roof above the hut, elsewhere on the sand
        const under = Math.abs(x) < 0.72 && Math.abs(z) < 0.6;
        const floor = under ? 1.25 - Math.abs(x) * 0.62 : 0.05;
        const ph = (t * 1.3 + i * 0.137) % 1;
        d.position.set(x, floor + (2.6 - floor) * (1 - ph), z);
        d.visible = t > 0.7;
      });
    },
  };
}

// ---------- emergency crate: ropes, straps and a charged battery ----------

function emergencyCrate(): ItemModel {
  const root = new Group();
  const { g, lid } = openCrate(1.1, 0.55, 0.75, 0xc8452f);
  g.add(at(box(0.3, 0.1, 0.005, PAL.white), 0, 0.3, 0.38));
  g.add(at(box(0.1, 0.3, 0.005, PAL.white), 0, 0.3, 0.381));
  root.add(g);
  const rope = new Mesh(new TorusGeometry(0.17, 0.05, 6, 14), mat(PAL.rope));
  rope.rotation.x = Math.PI / 2;
  const coil = new Group();
  coil.add(rope);
  const rope2 = at(new Mesh(new TorusGeometry(0.13, 0.045, 6, 14), mat(PAL.rope)), 0, 0.06, 0);
  rope2.rotation.x = Math.PI / 2;
  coil.add(rope2);
  const strap = new Group();
  strap.add(box(0.5, 0.04, 0.09, PAL.orange));
  strap.add(at(box(0.08, 0.06, 0.11, PAL.metal), 0.2, 0, 0));
  strap.rotation.z = 0.3;
  const bat = new Group();
  bat.add(box(0.24, 0.4, 0.16, 0x2c2c2c));
  bat.add(at(box(0.09, 0.05, 0.07, PAL.metal), 0, 0.22, 0));
  const glow = ownMat(0x4dff4d, { emissive: 0x33ff33, emissiveIntensity: 0.8 });
  for (let i = 0; i < 4; i++) bat.add(at(box(0.18, 0.06, 0.005, glow), 0, -0.13 + i * 0.09, 0.082));
  const items = [coil, strap, bat];
  root.add(...items);
  root.rotation.y = 0.45;
  const spots: [number, number, number][] = [
    [-0.58, 0.9, 0.5],
    [0, 1.08, 0.55],
    [0.58, 0.95, 0.5],
  ];
  return {
    root,
    anim(t) {
      dropIn(g, t);
      lid.rotation.x = -2.5 * easeBack(span(t, 0.7, 1.2));
      popItems(items, spots, t, 1.1);
      bat.rotation.y = -0.3 + 0.3 * Math.sin(t);
      glow.emissiveIntensity = 0.5 + 0.5 * Math.abs(Math.sin(t * 3));
    },
  };
}

// ---------- raft bobbing on the waves ----------

function raft(): ItemModel {
  const root = new Group();
  const sea = waterDisc(1.5);
  sea.position.y = 0.02;
  root.add(sea);
  const r = new Group();
  for (let i = 0; i < 6; i++) {
    const log = cyl(0.09, 1.3, i % 2 ? PAL.trunk : PAL.woodLight, 7);
    log.rotation.x = Math.PI / 2;
    r.add(at(log, -0.45 + i * 0.18, 0.2, 0));
  }
  for (const z of [-0.45, 0.45]) r.add(at(box(1.15, 0.05, 0.1, PAL.woodDark), 0, 0.3, z));
  for (const x of [-0.35, 0.35]) {
    const b = barrel(0.14, 0.9, PAL.blue);
    b.position.set(x, 0.07, 0);
    r.add(b);
  }
  r.add(at(cyl(0.025, 0.9, PAL.trunk, 6), 0.3, 0.7, -0.3));
  const flag = box(0.3, 0.2, 0.01, PAL.red);
  r.add(at(flag, 0.46, 1.03, -0.3));
  root.add(r);
  return {
    root,
    anim(t) {
      dropIn(r, t);
      if (t > 0.55) {
        r.position.y = 0.04 * Math.sin(t * 2.2);
        r.rotation.z = 0.05 * Math.sin(t * 1.7);
        r.rotation.x = 0.04 * Math.sin(t * 1.3 + 1);
      }
      flag.scale.x = 1 + 0.1 * Math.sin(t * 7);
    },
  };
}
