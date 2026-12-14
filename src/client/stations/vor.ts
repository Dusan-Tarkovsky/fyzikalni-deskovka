// Stanoviště 5 – Vor (Archimédův zákon): scene, controls and notes (rules: shared/stations/vor.ts).
// The beach is at x < shoreX(z), the lagoon (surface y = 0) beyond it: a sandy bank falls to the seabed (y = −1.5) over
// BANK_W. Around the raft's path (|z| < 1.4) the shoreline is straight at SHORE. The raft is built at O0 from
// the material pile in front of it and launched +x into the lagoon. Everything of the raft (floats, deck, cargo) lives
// in one group at the raft origin O (floats' bottom), with a tilt pivot 0.3 m above it for capsizing.
import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, Quaternion, Scene, Vector3 } from "three";
import { f2, f3, smoothstep } from "../../shared/format";
import {
  vor,
  vorDraft,
  vorSlot,
  vorSums,
  VOR,
  VOR_TYPY,
  type VorOutcome,
  type VorParams,
  type VorPiece,
  type VorVariant,
} from "../../shared/stations/vor";
import { Arrow, PAL, at, ball, barrel, box, crate, cyl, disposeTree, environment, label, mat, palm, pebbles, person, rock, water } from "../render/kit";
import { button } from "../ui/controls";
import { h } from "../ui/dom";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const SHORE = -0.6; // shoreline along the raft's path
const SEABED = -1.5;
const BANK_W = 1.0; // horizontal run of the bank from the shoreline down to the seabed
const FLOAT_R = 0.25; // half-width of the widest float (barrel)
const O0 = new Vector3(-2.3, 0, 0); // build site
const PIVOT = 0.3; // capsizing pivot above the raft origin
const Y_PALUBA = 0.58;
const LAUNCH_X = 3.6; // raft travel during the launch
const SAIL_V = 1.4; // m/s
const F_SCALE = 1 / 5000; // arrow length per newton
const T_BUILD = 1.6;
// The legacy pile started at x = −3.6, which put its last column (x = −0.5) past the bank; shifted 0.5 m inland.
const PILE_X0 = -4.1;

const C = {
  sud: 0x3359a6,
  kanystr: 0xd92619,
  kmen: 0x80542b,
  kmenEnd: 0xd9b373,
  plank: 0xb88c52,
  rail: 0x8c6638,
  sand: 0xf2dea0,
  wetSand: 0xdcc38c,
  shallow: 0xcdb27a,
  deep: 0x8a8063,
  water: 0x2a86c8,
  fg: 0xd42a2a,
  fvz: 0x1aa61a,
} as const;

/** Pseudo-random 0..1 from a position (deterministic terrain jitter). */
function noise(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Shoreline x at depth z: straight at SHORE around the raft's path, bulging gently into the lagoon elsewhere. */
function shoreX(z: number): number {
  const wiggle = 0.25 + 0.22 * Math.sin(0.62 * z + 0.5) + 0.12 * Math.sin(1.7 * z);
  return SHORE + smoothstep((Math.abs(z) - 1.4) / 2.5) * Math.max(0, wiggle);
}

/** Ground height without jitter: flat beach at 0, then the bank curving down to the seabed. */
function groundY(x: number, z: number): number {
  const d = x - shoreX(z);
  if (d <= 0) return 0;
  const t = Math.min(1, d / BANK_W);
  return SEABED * (1 - (1 - t) * (1 - t));
}

/** Grid coordinates from a..b with the given step (b included). */
function steps(a: number, b: number, step: number): number[] {
  const n = Math.round((b - a) / step);
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

/** Beach + bank + seabed as one faceted, vertex-coloured mesh; dense only around the shoreline. */
function terrain(): Mesh {
  const xs = [...steps(-40, -3, 1.5), ...steps(-2.8, 2.4, 0.2), ...steps(4, 60, 1.6)];
  const zs = [...steps(-110, -16, 2.5), ...steps(-15, 12, 0.5), ...steps(14, 30, 2)];
  const y = (x: number, z: number) => {
    const d = x - shoreX(z);
    // Beach jitter stays above 0 so the water (whose crests reach −0.01) never shows through the sand.
    if (d <= 0) return 0.018 * noise(x, z);
    return groundY(x, z) + 0.06 * (noise(x, z) - 0.5) * Math.min(1, d / BANK_W);
  };
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  const sand = new Color(C.sand);
  const wet = new Color(C.wetSand);
  const shallow = new Color(C.shallow);
  const deep = new Color(C.deep);
  const tri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) => {
    const ay = y(ax, az);
    const by = y(bx, bz);
    const cy = y(cx, cz);
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    const my = (ay + by + cy) / 3;
    const mx = (ax + bx + cx) / 3;
    const mz = (az + bz + cz) / 3;
    if (my > -0.03) c.copy(mx - shoreX(mz) > -0.35 ? wet : sand);
    else c.copy(shallow).lerp(deep, Math.min(1, -my / -SEABED));
    c.multiplyScalar(1 + (noise(mx + 3.1, mz) - 0.5) * 0.08);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  };
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < zs.length; j++) {
      const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]];
      tri(x0, z0, x0, z1, x1, z0);
      tri(x1, z0, x0, z1, x1, z1);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new Mesh(g, mat(0xffffff, { vertexColors: true }));
  m.receiveShadow = true;
  return m;
}

/** Pile position of piece i relative to the build site. */
const pileLocal = (i: number) => new Vector3(PILE_X0 + 0.62 * (i % 6) - O0.x, 0, 1.8 + 0.6 * Math.floor(i / 6));
const slotLocal = (i: number) => {
  const [x, z] = vorSlot(i);
  return new Vector3(x, 0, z);
};

/** One float with its bottom at the origin (legacy `tvar`). */
function makeFloat(pc: VorPiece): Group {
  const g = new Group();
  if (pc === "sud") {
    g.add(at(barrel(0.25, 0.42, C.sud), 0, 0.25, 0));
  } else if (pc === "kanystr") {
    g.add(at(box(0.3, 0.42, 0.4, C.kanystr), 0, 0.21, 0));
    g.add(at(cyl(0.045, 0.08, 0x333333, 6), 0, 0.46, 0.1));
    g.add(at(box(0.05, 0.05, 0.16, 0xa81d13), 0, 0.445, -0.08));
  } else {
    const log = cyl(0.24, 0.5, C.kmen, 8);
    log.rotation.x = Math.PI / 2;
    log.position.y = 0.24;
    g.add(log);
    for (const z of [-0.25, 0.25]) {
      const end = cyl(0.2, 0.012, C.kmenEnd, 8);
      end.rotation.x = Math.PI / 2;
      end.position.set(0, 0.24, z);
      g.add(end);
    }
  }
  return g;
}

export const vorClient: StationClient<VorVariant, VorParams, VorOutcome> = {
  def: vor,
  actionLabel: "Spustit na vodu",
  idleStatus: "Vyberte materiál tlačítky +, pak stiskněte Sestavit vor.",
  runningStatus: () => "Nakládáme posádku a zásoby…",
  theory: `<h3>Zápis do sešitu: Archimédův zákon</h3>
<h4>1. Vztlaková síla</h4>
<p>Na každé těleso ponořené do kapaliny působí kapalina silou svisle <b>vzhůru</b> – vztlakovou silou F<sub>vz</sub>.</p>
<h4>2. Archimédův zákon</h4>
<p><i>Těleso ponořené do kapaliny je nadlehčováno vztlakovou silou, jejíž velikost se rovná velikosti tíhové síly kapaliny stejného objemu, jako je ponořená část tělesa.</i></p>
<p class="formula"><b>F<sub>vz</sub> = V · ρ<sub>k</sub> · g</b></p>
<p>V … objem ponořené části tělesa [m³], &nbsp; ρ<sub>k</sub> … hustota kapaliny [kg/m³], &nbsp; g = 10 N/kg</p>
<h4>3. Potopí se, vznáší se, nebo plove?</h4>
<ul>
<li>F<sub>g</sub> &gt; F<sub>vz</sub> … těleso <b>klesá ke dnu</b>, ρ<sub>t</sub> &gt; ρ<sub>k</sub></li>
<li>F<sub>g</sub> = F<sub>vz</sub> při úplném ponoření … těleso se <b>vznáší</b>, ρ<sub>t</sub> = ρ<sub>k</sub></li>
<li>těleso <b>plove</b>, když se vynoří jen tolik, aby F<sub>vz</sub> = F<sub>g</sub>, ρ<sub>t</sub> &lt; ρ<sub>k</sub></li>
</ul>
<h4>4. Vor</h4>
<p>Plováky vytlačí nejvýše objem V a dají největší vztlakovou sílu F<sub>vz,max</sub> = V · ρ<sub>k</sub> · g.<br>
Vor neklesne ke dnu, když <b>F<sub>vz,max</sub> ≥ F<sub>g</sub></b> = celková hmotnost · g.<br>
Pro bezpečnou plavbu potřebujeme <b>rezervu</b> – plováky nesmí být ponořené celé, jinak vlny zaplaví palubu.</p>
<h4>5. Příklad</h4>
<p>4 sudy po 0,2 m³: V = 0,8 m³, mořská voda ρ = 1025 kg/m³<br>
F<sub>vz,max</sub> = 0,8 · 1025 · 10 = <b>8200 N</b><br>
hmotnost: plošina 60 kg + sudy 60 kg + náklad 300 kg = 420 kg, &nbsp; F<sub>g</sub> = 420 · 10 = <b>4200 N</b><br>
8200 N je mnohem víc než 4200 N → vor bezpečně plove s rezervou.</p>
<h4>6. Na čem ještě záleží</h4>
<ul>
<li>Těžký plovák, například kmen, sám mnoho vztlaku spotřebuje na udržení vlastní tíhy.</li>
<li>Ve slané mořské vodě je vztlak o trochu větší než ve sladké, protože mořská voda má větší hustotu.</li>
<li>Plováky je třeba rozmístit <b>souměrně</b>, jinak se vor nakloní a převrátí.</li>
</ul>`,

  create(ctx) {
    const v = ctx.variant;
    let p: VorParams = vor.defaultParams(v);
    /** Becomes true with the first reset/showEnd (the initial sync): later built false → true flips animate. */
    let synced = false;
    const scene = new Scene();
    environment(scene, { shadowRadius: 8, center: new Vector3(-1, 0, 0.5) });

    // ----- beach, bank, lagoon (running far into the fog so no edge shows) -----
    scene.add(terrain());
    // The surface sits 4 cm low so its crests (±3 cm) stay under the beach; it starts under the sand.
    const seaW = 62;
    const sea = water(seaW, 140, { color: C.water, opacity: 0.4, amp: 0.012, cell: 1.6 });
    sea.mesh.position.set(SHORE - 1 + seaW / 2, -0.04, -40);
    scene.add(sea.mesh);
    // Rocks along the shoreline (clear of the launch path |z| < 1.4) and a few on the seabed.
    for (const [z, dx, s, seed] of [
      [-1.9, 0.05, 0.28, 31],
      [-2.5, -0.15, 0.18, 32],
      [-4.1, 0.1, 0.34, 33],
      [-6.2, -0.05, 0.25, 34],
      [-8.5, 0.15, 0.4, 35],
      [4.4, 0.15, 0.2, 37],
    ]) {
      const x = shoreX(z) + dx;
      const r = rock(s * 1.3, s, s, seed, seed % 2 ? PAL.rock : PAL.rockDark, 1);
      r.position.set(x, r.position.y + groundY(x, z) - s * 0.35, z);
      scene.add(r);
    }
    for (const [x, z, s, seed] of [
      [2.2, -2.6, 0.3, 41],
      [3.4, 2.2, 0.22, 42],
      [4.6, -1.2, 0.26, 43],
    ]) {
      const r = rock(s * 1.4, s * 0.7, s, seed, PAL.rockDark);
      r.position.set(x, r.position.y + SEABED, z);
      scene.add(r);
    }
    const nearPile = (x: number, z: number) => x > PILE_X0 - 0.5 && x < -0.4 && z > 1.3 && z < 3.8;
    const nearRaft = (x: number, z: number) => Math.abs(x - O0.x) < 1.5 && Math.abs(z) < 1.1;
    scene.add(pebbles(4, 30, -9, -1, -6, 6, (x, z) => nearPile(x, z) || nearRaft(x, z)));
    for (const [x, z, hgt] of [
      [-5.0, -3.0, 3.5],
      [-4.0, -4.5, 4.0],
      [-6.5, -2.0, 3.2],
    ]) {
      const pl = palm(hgt, Math.round(x * 13 + z * 7), 0.3);
      pl.position.set(x, 0, z);
      pl.rotation.y = 0.4 + x * 0.7;
      scene.add(pl);
    }

    // Small decorative heap in front (legacy), plus the labels.
    for (const [y, z, col] of [
      [0.08, 2.95, C.kmen],
      [0.08, 3.12, C.kmen],
      [0.22, 3.03, 0x8c5e33],
    ]) {
      const log = cyl(0.08, 0.7, col, 7);
      log.rotation.z = Math.PI / 2;
      log.position.set(-1.95, y, z);
      scene.add(log);
    }
    scene.add(at(barrel(0.15, 0.35, C.sud, true), -1.65, 0.175, 3.4));
    scene.add(at(box(0.18, 0.24, 0.22, C.kanystr), -2.05, 0.12, 3.45));
    scene.add(at(label("hromada materiálu", { size: 0.24, color: "#664d1a" }), -3.5, 0.1, 3.1));
    scene.add(at(label("místo stavby voru", { size: 0.24, color: "#664d1a" }), O0.x, 1.5, -0.9));

    // ----- raft -----
    const raft = new Group();
    const tilt = new Group();
    tilt.position.y = PIVOT;
    const body = new Group();
    body.position.y = -PIVOT;
    tilt.add(body);
    raft.add(tilt);
    scene.add(raft);

    const deck = new Group();
    for (let k = 0; k < 6; k++) deck.add(at(box(0.36, 0.06, 1.6, C.plank), -1.0 + 0.4 * k, Y_PALUBA - 0.04, 0));
    for (const z of [-0.75, 0.75]) deck.add(at(box(2.4, 0.08, 0.1, C.rail), 0, Y_PALUBA - 0.1, z));
    body.add(deck);

    const top = Y_PALUBA - 0.01;
    const cargo = new Group();
    cargo.add(at(crate(0.5, 0.4, 0.45, 0x996633), 0, top, 0));
    cargo.add(at(person({ shirt: 0xd95933, height: 1.05 }), -0.7, top, -0.3));
    cargo.add(at(person({ shirt: 0x3373cc, height: 1.05 }), 0.7, top, 0.3));
    const sack = ball(0.16, 0xccbf8c, 1);
    sack.scale.set(1, 0.8, 1);
    cargo.add(at(sack, 0.55, top + 0.12, -0.45));
    body.add(cargo);

    let floats: { pc: VorPiece; g: Group }[] = [];
    function syncFloats(pieces: VorPiece[]): void {
      for (let i = 0; i < Math.max(pieces.length, floats.length); i++) {
        if (floats[i]?.pc === pieces[i]) continue;
        if (floats[i]) {
          body.remove(floats[i].g);
          disposeTree(floats[i].g);
        }
        if (i < pieces.length) {
          floats[i] = { pc: pieces[i], g: makeFloat(pieces[i]) };
          body.add(floats[i].g);
        }
      }
      floats.length = pieces.length;
    }

    // ----- forces -----
    const arrowG = new Arrow(C.fg, 0.035);
    const arrowVz = new Arrow(C.fvz, 0.035);
    const lblG = label("F_{g}", { size: 0.22, color: "#c00000" });
    const lblVz = label("F_{vz}", { size: 0.22, color: "#007a00" });
    scene.add(arrowG, arrowVz, lblG, lblVz);
    function arrows(o: VorOutcome | null): void {
      for (const a of [arrowG, arrowVz, lblG, lblVz]) a.visible = o !== null;
      if (!o) return;
      const Fvz = Math.min(o.Fg, o.Fmax);
      const base = raft.position.clone().add(new Vector3(1.5, 0.3, 0.9));
      arrowG.set(base, new Vector3(0, -o.Fg * F_SCALE, 0));
      arrowVz.set(base.clone().add(new Vector3(0.15, 0, 0)), new Vector3(0, Fvz * F_SCALE, 0));
      lblG.position.copy(base).add(new Vector3(-0.3, (-o.Fg * F_SCALE) / 2, 0));
      lblVz.position.copy(base).add(new Vector3(0.45, (Fvz * F_SCALE) / 2, 0));
    }

    /** Raft at rest on the beach: floats on the pile or in their slots, no cargo, upright. */
    function idlePose(): void {
      syncFloats(p.pieces);
      floats.forEach((fl, i) => fl.g.position.copy(p.built ? slotLocal(i) : pileLocal(i)));
      deck.visible = p.built;
      cargo.visible = false;
      raft.position.copy(O0);
      tilt.quaternion.identity();
      arrows(null);
    }

    const buildTl = new Timeline();
    function animateBuild(): void {
      ctx.live("Stavíme vor…", "work");
      deck.visible = false;
      void buildTl.run([
        {
          dur: T_BUILD,
          tick: (u) =>
            floats.forEach((fl, i) =>
              fl.g.position.lerpVectors(pileLocal(i), slotLocal(i), u).add(new Vector3(0, 0.9 * Math.sin(Math.PI * u), 0)),
            ),
        },
        {
          dur: 0,
          tick: () => {
            idlePose();
            ctx.live("Vor je postavený! Stiskněte Spustit na vodu.", "work");
          },
        },
      ]);
    }

    // ----- outcome animation (legacy modes naklad → spust → vyplouva / selhani) -----
    const tl = new Timeline();
    const axisV = new Vector3();
    const q = new Quaternion();
    const launchX = O0.x + LAUNCH_X;
    let leftFloat = 0; // x of the raft's leftmost float edge relative to O
    function launched(pp: VorParams): void {
      buildTl.cancel();
      p = pp;
      syncFloats(p.pieces);
      floats.forEach((fl, i) => fl.g.position.copy(slotLocal(i)));
      deck.visible = true;
      cargo.visible = true;
      leftFloat = Math.min(...p.pieces.map((_, i) => vorSlot(i)[0])) - FLOAT_R;
      raft.position.copy(O0);
      tilt.quaternion.identity();
      arrows(null);
    }
    function launchAt(o: VorOutcome, u: number): void {
      const x = O0.x + LAUNCH_X * u;
      // Legacy descent, but never below the bank under the leftmost float (it slides off the edge instead).
      const y = o.result === "potop" ? 0 : Math.max(vorDraft(o) * Math.max(0, (u - 0.4) / 0.6), groundY(x + leftFloat, 0));
      raft.position.set(x, y, 0);
      arrows(o);
    }
    /** Final phase at t seconds. */
    function finalAt(o: VorOutcome, t: number): void {
      const y = vorDraft(o);
      switch (o.result) {
        case "ok":
          raft.position.set(launchX + SAIL_V * t, y + 0.004 * Math.sin(4 * t), 0);
          arrows(t >= VOR.T_VYPLUJE ? null : o);
          return;
        case "potop":
          raft.position.set(launchX, -0.6 * t, 0);
          arrows(o);
          return;
        case "prevrat":
          raft.position.set(launchX, y, 0);
          tilt.quaternion.copy(q.setFromAxisAngle(axisV.set(o.axis[0], 0, o.axis[1]), -1.2 * t));
          arrows(null);
          return;
        case "hluboko":
          raft.position.set(launchX, y + 0.02 * Math.sin(5 * t), 0);
          arrows(o);
          return;
      }
    }
    const finalDur = (o: VorOutcome) =>
      ({ ok: VOR.T_VYPLUJE, potop: VOR.T_POTOP, prevrat: VOR.T_PREVRAT, hluboko: VOR.T_HLUBOKO, nesestaven: 0 })[o.result];

    // ----- controls -----
    const counter = h("div", { class: "ctl-note" });
    function showCounter(): void {
      const s = vorSums(p.pieces);
      counter.innerHTML =
        `Na hromadě / ve voru: sudů <b>${s.pocty.sud}</b>, kanystrů <b>${s.pocty.kanystr}</b>, kmenů <b>${s.pocty.kmen}</b>, ` +
        `celkem <b>${p.pieces.length}/${VOR.MAX_KUSU}</b><br>objem: <b>${f3(s.V)} m³</b>, hmotnost plováků: <b>${s.m} kg</b>`;
    }
    const edit = (np: VorParams, msg: string) => {
      if (ctx.locked()) return;
      ctx.setParams(np);
      ctx.live(msg, "neutral");
    };
    const add = (pc: VorPiece) => {
      if (ctx.locked()) return;
      if (p.pieces.length >= VOR.MAX_KUSU) return ctx.live("Pod vor se vejde nejvýše 12 plováků!", "warn");
      edit({ pieces: [...p.pieces, pc], built: false }, `Na hromadu přibyl: ${VOR_TYPY[pc].nazev}. Až budete mít vše, stiskněte Sestavit vor.`);
    };
    const buttons = [
      button("+ sud 200 l", () => add("sud")),
      button("+ kanystr 50 l", () => add("kanystr")),
      button("+ kmen", () => add("kmen")),
      button("− odebrat poslední", () => {
        if (p.pieces.length) edit({ pieces: p.pieces.slice(0, -1), built: false }, "Poslední kus materiálu odebrán.");
      }),
      button("Rozebrat vše", () => edit({ pieces: [], built: false }, "Vše rozebráno. Vyberte materiál tlačítky +.")),
    ];
    const buildBtn = button("Sestavit vor", () => {
      if (ctx.locked()) return;
      if (p.built) return ctx.live("Vor už stojí. Můžete ho spustit na vodu.", "neutral");
      if (!p.pieces.length) return ctx.live("Nejdřív si vyberte materiál – tlačítka + sud, + kanystr, + kmen.", "warn");
      ctx.setParams({ ...p, built: true });
    });
    const controls = h(
      "div",
      { class: "ctl-group" },
      h("div", { class: "ctl" }, h("span", { class: "ctl-label", text: "1. Vyberte materiál" }), h("div", { class: "segs" }, ...buttons.map((b) => b.el))),
      counter,
      h("div", { class: "ctl" }, h("span", { class: "ctl-label", text: "2. Postavte" }), h("div", { class: "segs" }, buildBtn.el)),
    );

    showCounter();
    idlePose();

    return {
      scene,
      camera: { position: [1.7, 4.6, 9.5], target: [-0.6, 0.0, 0.5], fov: 45, minDistance: 4, maxDistance: 18 },
      controls,
      info: () =>
        `Posádka a zásoby: <b>${v.naklad} kg</b>, &nbsp; plošina voru: <b>${VOR.M_PLOSINA} kg</b><br>` +
        `Voda: ${v.voda}, hustota <b>ρ = ${v.rho} kg/m³</b>, &nbsp; g = ${VOR.G} N/kg<br>` +
        `Materiál: ${(["sud", "kanystr", "kmen"] as const)
          .map((pc) => `<b>${VOR_TYPY[pc].nazev}</b> – objem ${f2(VOR_TYPY[pc].V)} m³, hmotnost ${VOR_TYPY[pc].m} kg`)
          .join("; &nbsp; ")}<br>` +
        `Pod vor se vejde nejvýše <b>${VOR.MAX_KUSU}</b> plováků. Pro bezpečnou plavbu potřebuje vor <b>rezervu</b>: největší vztlaková síla musí být výrazně větší než tíhová síla.`,
      setParams(np) {
        const prev = p;
        p = np;
        showCounter();
        if (tl.running) return;
        const flip = synced && !prev.built && np.built && prev.pieces.join() === np.pieces.join();
        if (flip) {
          syncFloats(p.pieces);
          animateBuild();
        } else {
          buildTl.cancel();
          idlePose();
        }
      },
      setLocked(locked) {
        for (const b of [...buttons, buildBtn]) b.setDisabled(locked);
      },
      play(o, pp) {
        synced = true;
        launched(pp);
        if (o.result === "nesestaven") return tl.run([]);
        return tl.run([
          { dur: VOR.T_NAKLAD, tick: () => {} },
          { dur: 0, tick: () => ctx.live("Spouštíme vor na vodu…", "work") },
          { dur: VOR.T_SPUST, tick: (u) => launchAt(o, u) },
          {
            dur: 0,
            tick: () => {
              if (o.ok) ctx.live(vor.report(v, pp, o).status, "ok");
            },
          },
          { dur: finalDur(o), tick: (_s, t) => finalAt(o, t) },
        ]);
      },
      showEnd(o, pp) {
        synced = true;
        tl.cancel();
        if (o.result === "nesestaven") {
          p = pp;
          idlePose();
          return;
        }
        launched(pp);
        finalAt(o, finalDur(o));
      },
      reset() {
        synced = true;
        tl.cancel();
        buildTl.cancel();
        idlePose();
      },
      update(dt, time) {
        tl.update(dt);
        buildTl.update(dt);
        sea.update(time);
      },
      dispose() {},
    };
  },
};
