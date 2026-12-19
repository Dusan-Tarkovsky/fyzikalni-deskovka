// Stanoviště 4 – Kladky a kladkostroje: scene, controls, graph and notes (rules: shared/stations/kladky.ts).
// The island terrain carves a ravine between two hills (floor y = −0.3 for |x| < 1.4, both rims at y = 2.7, see
// world.ts SITE_SHAPES). The station adds crisp rock walls near the apparatus, rubble, a beam on two A-frames across
// the ravine with a trolley on it, the pulley block hanging from the trolley, the emergency crate on the ravine floor
// and the team on the +x rim. After a successful lift the team throws a second rope to the trolley, pulls the crate
// to its rim and sets it down there.
import { Group, Vector3, type Mesh, type Object3D } from "three";
import { f0, f1, f2 } from "../../shared/format";
import { kladky, KLADKY, kladkyN, kladkyPlatne, kladkySila, type KladkyOutcome, type KladkyParams, type KladkyVariant } from "../../shared/stations/kladky";
import { Arrow, PAL, alignBetween, at, ball, box, crate, cyl, disposeTree, label, pebbles, person, rng, rock, rod } from "../render/kit";
import { note, slider } from "../ui/controls";
import { h } from "../ui/dom";
import { gText, nu, q, taskHtml } from "../ui/task";
import { GC, sample } from "../ui/graph";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const H = KLADKY.H;
const CRATE_W = 1.4;
const CRATE_H = 0.7;
const CRATE_D = 0.9;
const FLOOR_Y = -0.3; // ravine floor, where the crate lies
const LEDGE_Y = FLOOR_Y + H; // both rims (the team stands on the +x one)
const Y_BREVNO = LEDGE_Y + 1.95; // beam axis
const Y_HORNI = LEDGE_Y + 1.5; // centres of the fixed pulleys
const R_K = 0.11; // pulley radius = half the rope spacing
const PULLEY_T = 0.08;
const ROPE_R = 0.02;
/** Trolley (and crate) x above the ravine floor and above the team's rim. */
const X_START = 0;
const X_END = 2.3;
/** The crate is lifted this much above the ledge while it is pulled across. */
const CLEAR = 0.1;
const TYM_X = 4.3;
const TYM2_X = 4.85;
const TAH = new Vector3(4.1, LEDGE_Y, -0.9); // the castaway with the second rope
const PERSON_H = 1.35;
const COIL = new Vector3(5.3, LEDGE_Y, 0.6);

const C_CLIFF = 0x8c8073;
const C_CLIFF2 = 0x7a6e61;
const C_FLOOR = 0x7d7468;
/** Rim grass, the island terrain's colour at that height (world.ts mesh(): 2 < y < 4). */
const C_RIM = 0x62a944;
const C_CRATE = 0xc8452f;
/** Rock wall blocks: from the ravine edge outwards over the terrain's wall slope, top just above the ground. */
const WALL_X0 = 1.4;
const WALL_X1 = 2.7;
const WALL_Z0 = -8;
const WALL_Z1 = 8;
const C_WOOD = 0x80542e;
const C_FIXED = 0x59596a;
const C_MOVABLE = 0x8c8c99;
const C_AXLE = 0x2f2f35;
const C_TROLLEY = 0x3d4a57;

/** x of supporting rope i relative to the trolley (legacy x_lana). */
const xLana = (i: number, n: number) => (i - (n - 1) / 2) * 2 * R_K - 0.15;
/** Lower pulley centres above the crate bottom. */
const YD0 = CRATE_H + 0.45;

const sHand = PERSON_H / 1.7;
/** Hands of a castaway (kit person, reach pose) turned to face −x. */
const hands = (x: number, z: number) => new Vector3(x - 0.45 * sHand, LEDGE_Y + 1.25 * sHand, z);
const RUKA = hands(TYM_X, 0);
const RUKA2 = hands(TYM2_X, 0);
const RUKA3 = hands(TAH.x, TAH.z);

export const kladkyClient: StationClient<KladkyVariant, KladkyParams, KladkyOutcome> = {
  def: kladky,
  actionLabel: "Táhnout",
  idleStatus: "Zvolte počet pevných a volných kladek a zkuste bednu zvednout.",
  runningStatus: () => "Táhneme…",
  graphText: `<h4>Jak číst graf</h4>
<ul>
<li>Na vodorovné ose je počet nosných lan <i>n</i>, na svislé ose potřebná tažná síla <i>F</i> v kilonewtonech, 1&nbsp;kN = 1&nbsp;000&nbsp;N.</li>
<li><b style="color:${GC.blue}">Modré body</b> ukazují sílu pro 1, 2, 3 … nosných lan. Křivka mezi nimi je <b>hyperbola</b> – síla a počet lan jsou <b>nepřímo úměrné</b>: dvakrát víc lan = poloviční síla.</li>
<li><b style="color:${GC.green}">Zelená čára</b> je síla vašeho týmu. Body <b>pod</b> zelenou čarou tým utáhne.</li>
<li><b style="color:${GC.purple}">Fialová svislá čára</b> ukazuje, kolik nosných lan nejvýše dovolí délka vašeho lana: <i>s</i> = <i>n</i> · <i>h</i>. Vpravo od ní lano nestačí.</li>
<li><b style="color:${GC.orange}">Oranžový bod</b> je vaše aktuální nastavení. Vyhovuje jen pásmo pod zelenou čarou a vlevo od fialové.</li>
</ul>`,
  theory: `<h3>Zápis do sešitu: Kladky a kladkostroje</h3>
<h4>1. Pevná kladka</h4>
<p>Je upevněná na místě a otáčí se kolem pevné osy. <b>Mění jen směr síly</b>, velikost ne: <i>F</i> = <i>F</i><sub>g</sub>.<br>
Výhoda: můžeme táhnout dolů a pomáhat si vlastní vahou.</p>
<h4>2. Volná kladka</h4>
<p>Pohybuje se spolu s břemenem. Břemeno visí na <b>dvou</b> lanech, každé nese polovinu: <i>F</i> = <i>F</i><sub>g</sub> : 2.</p>
<h4>3. Kladkostroj</h4>
<p>Spojení pevných a volných kladek. Je-li břemeno zavěšeno na <i>n</i> <b>nosných lanech</b>, potřebujeme sílu</p>
<p class="formula"><i>F</i> = <i>F</i><sub>g</sub> : <i>n</i> = <i>m</i> · <i>g</i> : <i>n</i></p>
<p>Nosná lana počítáme jen ta, která vedou k volným kladkám nebo k břemenu – ne konec, za který táhneme.</p>
<h4>4. Něco za něco</h4>
<p>Kladkostroj ušetří sílu, ale ne práci. Když zvedneme břemeno o výšku <i>h</i>, musíme přitáhnout lano délky</p>
<p class="formula"><i>s</i> = <i>n</i> · <i>h</i></p>
<p>Síla je <i>n</i>-krát menší, dráha <i>n</i>-krát delší. Práce <i>W</i> = <i>F</i> · <i>s</i> zůstává stejná jako bez kladek: <i>W</i> = <i>F</i><sub>g</sub> · <i>h</i>.</p>
<h4>5. Příklad</h4>
<p>Bedna <i>m</i> = 150&nbsp;kg, <i>g</i> = 10&nbsp;N/kg, <i>F</i><sub>g</sub> = 1&nbsp;500&nbsp;N, <i>h</i> = 3&nbsp;m, kladkostroj se 4 nosnými lany:<br>
<i>F</i> = 1&nbsp;500&nbsp;N : 4 = <b>375&nbsp;N</b>, &nbsp; <i>s</i> = 4 · 3&nbsp;m = <b>12&nbsp;m</b> lana, &nbsp; <i>W</i> = 375&nbsp;N · 12&nbsp;m = 4&nbsp;500&nbsp;J = 1&nbsp;500&nbsp;N · 3&nbsp;m.</p>
<h4>6. Zvednout, nebo přetáhnout?</h4>
<p>Nejvíc práce dá <b>zvednutí proti tíhové síle</b>: <i>W</i> = <i>F</i><sub>g</sub> · <i>h</i>. Na to jsme potřebovali kladkostroj.<br>
Přetažení po břevně je snadné: vozík na kolečkách jede <b>vodorovně</b>, bedna nemění výšku, takže proti tíhové síle nekonáme žádnou práci – překonáváme jen malé tření.</p>
<h4>7. Ve skutečnosti</h4>
<p>Kladky mají tření a lano i kladky něco váží, proto je skutečná síla o něco <b>větší</b> než <i>F</i><sub>g</sub> : <i>n</i>.<br>
Kladkostroje najdeme u jeřábů, na lodích, v horolezectví nebo v tělocvičnách u posilovacích strojů. Jeřáby mají kladkostroj zavěšený na pojízdné kočce – přesně jako náš vozík.</p>`,

  create(ctx) {
    const v = ctx.variant;
    const fg = v.m * v.g;
    let p: KladkyParams = kladky.defaultParams(v);
    const root = ctx.root;

    // ----- uneven ravine: rock walls near the apparatus (hide the terrain's one-cell slope), rocks, floor -----
    for (const side of [-1, 1]) {
      const top = LEDGE_Y + 0.02;
      const bottom = FLOOR_Y - 0.3;
      const wall = box(WALL_X1 - WALL_X0, top - bottom, WALL_Z1 - WALL_Z0, C_CLIFF);
      wall.position.set((side * (WALL_X0 + WALL_X1)) / 2, (top + bottom) / 2, (WALL_Z0 + WALL_Z1) / 2);
      const strata = box(0.02, 0.18, WALL_Z1 - WALL_Z0 - 0.02, C_CLIFF2);
      strata.position.set(side * (WALL_X0 - 0.005), (top + FLOOR_Y) / 2, (WALL_Z0 + WALL_Z1) / 2);
      // Grass on the rim, matching the island's colour, so the wall tops blend into the terrain.
      const cap = box(WALL_X1 - WALL_X0 + 0.02, 0.04, WALL_Z1 - WALL_Z0 + 0.02, C_RIM);
      cap.position.set((side * (WALL_X0 + WALL_X1)) / 2, top, (WALL_Z0 + WALL_Z1) / 2);
      root.add(wall, strata, cap);
    }
    root.add(at(box(2 * WALL_X0, 0.04, WALL_Z1 - WALL_Z0, C_FLOOR), 0, FLOOR_Y + 0.005, (WALL_Z0 + WALL_Z1) / 2));
    const r = rng(404);
    for (let k = 0; k < 14; k++)
      for (const side of [-1, 1]) {
        const top = LEDGE_Y;
        const rad = 0.15 + 0.1 * r();
        const s = rock(rad * 1.2, rad, rad * 1.1, 40 + k * 2 + (side > 0 ? 1 : 0), r() < 0.5 ? C_CLIFF2 : 0x857a6c);
        s.position.set(side * (1.4 + 0.1 * r() - rad * 0.35), FLOOR_Y + 0.1 + (k / 13) * (top - FLOOR_Y - 0.3), -1.8 + 3.6 * r());
        root.add(s);
      }
    for (let k = 0; k < 10; k++) {
      const s = rock(0.25 + 0.2 * r(), 0.2 + 0.25 * r(), 0.25 + 0.15 * r(), 90 + k, k % 2 ? C_CLIFF2 : C_CLIFF);
      s.position.set(-1.1 + 2.2 * r(), FLOOR_Y, -3.2 - 1.8 * r());
      root.add(s);
    }
    for (let k = 0; k < 8; k++)
      // around the crate, not under it
      root.add(at(rock(0.1 + 0.12 * r(), 0.08 + 0.08 * r(), 0.1 + 0.1 * r(), 60 + k, C_CLIFF2), -1.0 + 2.0 * r(), FLOOR_Y, (k % 2 ? 1 : -1) * (0.75 + 0.8 * r())));
    root.add(at(pebbles(17, 30, -1.2, 1.2, -1, 5), 0, FLOOR_Y, 0));

    // ----- beam on two A-frames (legs wide apart in z so the crate passes between them), trolley on the beam -----
    for (const [x0, x1, y0] of [
      [-3.8, -3.6, LEDGE_Y],
      [3.4, 3.2, LEDGE_Y],
    ] as const) {
      const top = new Vector3(x1, Y_BREVNO, 0);
      for (const z of [-1.3, 1.3]) root.add(rod(new Vector3(x0, y0 - 0.05, z), top, 0.08, C_WOOD, 7));
    }
    root.add(rod(new Vector3(-3.9, Y_BREVNO, 0), new Vector3(3.5, Y_BREVNO, 0), 0.1, C_WOOD, 8));
    const trolley = new Group();
    trolley.add(at(box(0.6, 0.1, 0.34, C_TROLLEY), 0, -0.14, 0));
    for (const wx of [-0.2, 0.2])
      for (const wz of [-0.15, 0.15]) {
        const wheel = cyl(0.07, 0.04, C_AXLE, 10);
        wheel.rotation.x = Math.PI / 2;
        trolley.add(at(wheel, wx, 0.08, wz));
      }
    for (const wz of [-0.16, 0.16]) trolley.add(at(box(0.6, 0.26, 0.02, C_TROLLEY), 0, 0, wz));
    root.add(trolley);

    // ----- the team on the high side, the rope coil behind them, the castaway with the second rope -----
    const p1 = person({ shirt: 0xd95933, height: PERSON_H, reach: true });
    const p2 = person({ shirt: 0x3373cc, height: PERSON_H, reach: true });
    const p3 = person({ shirt: 0x2e9e5b, height: PERSON_H, reach: true });
    p1.position.set(TYM_X, LEDGE_Y, 0);
    p2.position.set(TYM2_X, LEDGE_Y, 0);
    p3.position.copy(TAH);
    p1.rotation.y = p2.rotation.y = p3.rotation.y = Math.PI; // facing the ravine (−x)
    root.add(p1, p2, p3);
    const coil = cyl(0.25, 1, PAL.rope, 12);
    coil.position.copy(COIL);
    root.add(coil);
    const coilRing = cyl(0.27, 0.03, 0xb89b5c, 12);
    root.add(coilRing);
    root.add(rod(RUKA, RUKA2, ROPE_R, PAL.rope));
    const tailMid = new Vector3(4.7, LEDGE_Y + 0.35, 0.45);
    root.add(rod(RUKA2, tailMid, ROPE_R, PAL.rope));
    const tail = rod(tailMid, COIL, ROPE_R, PAL.rope);
    root.add(tail);
    // Pulled end of the hoist rope (last fixed pulley → hands) and the second rope (trolley → third castaway).
    const haul = rod(RUKA, RUKA2, ROPE_R, PAL.rope);
    const tag = rod(RUKA3, RUKA2, ROPE_R, 0xc2452d);
    root.add(haul, tag);
    // A spare coil of the second rope at the third castaway's feet.
    const tagCoil = cyl(0.18, 0.12, 0xc2452d, 10);
    tagCoil.position.set(TAH.x + 0.45, LEDGE_Y + 0.06, TAH.z - 0.3);
    root.add(tagCoil);

    // ----- crate -----
    // The plane's emergency crate (red with a white cross, as in the inventory).
    const crateG = crate(CRATE_W, CRATE_H, CRATE_D, C_CRATE);
    crateG.add(at(box(0.42, 0.13, 0.02, PAL.white), 0, CRATE_H / 2, CRATE_D / 2 + 0.01));
    crateG.add(at(box(0.13, 0.42, 0.02, PAL.white), 0, CRATE_H / 2, CRATE_D / 2 + 0.011));
    crateG.userData.storyItem = true; // shown by the scene after solving instead (ui/station-scene.ts): hidden meanwhile
    root.add(crateG);

    // ----- force arrows -----
    const sipG = new Arrow(PAL.red, 0.04);
    const lblG = label("*F*_{g}", { size: 0.4, color: "#c0281e", background: null });
    const sipF = new Arrow(0x1a991a, 0.04);
    const lblF = label("*F*", { size: 0.4, color: "#007300", background: null });
    root.add(sipG, lblG, sipF, lblF);
    // the crate's weight goes with the crate while the scene shows it (ui/station-scene.ts)
    sipG.userData.storyItem = lblG.userData.storyItem = true;

    // ----- pulley block (in trolley-relative x), rebuilt from the set-up -----
    let block = new Group();
    let lower = new Group(); // moves with the hook (lower pulleys, lower block, hook rod)
    let ropes: { mesh: Mesh; x: number }[] = [];
    let built = "";
    let n = 1;
    let valid = true;
    /** Where the pulled end leaves the last fixed pulley (trolley-relative x). */
    let zacX = 0;
    const pulley = (x: number, y: number, color: number): Group => {
      const g = new Group();
      const disc = cyl(R_K, PULLEY_T, color, 12);
      disc.rotation.x = Math.PI / 2;
      const axle = cyl(0.025, PULLEY_T + 0.04, C_AXLE, 6);
      axle.rotation.x = Math.PI / 2;
      g.add(disc, axle);
      g.position.set(x, y, 0);
      return g;
    };
    /** Side plates joining a pulley to its block (dy > 0: block above). */
    const cheeks = (x: number, y: number, dy: number, color: number): Object3D[] =>
      [-1, 1].map((sz) => at(box(0.05, Math.abs(dy), 0.012, color), x, y + dy / 2, sz * (PULLEY_T / 2 + 0.01)));

    function build(pp: KladkyParams): void {
      const key = `${pp.pevne}/${pp.volne}`;
      if (key === built) return;
      built = key;
      root.remove(block);
      disposeTree(block);
      block = new Group();
      lower = new Group();
      ropes = [];
      block.add(lower);
      root.add(block);
      n = kladkyN(pp);
      valid = kladkyPlatne(pp);
      const yHang = Y_BREVNO - 0.19;
      if (!valid) {
        // The pulleys only lie ready: fixed ones hung on the trolley, movable ones on the crate; no rope can be threaded.
        for (let k = 0; k < pp.pevne; k++) {
          const x = -0.6 + 0.3 * k;
          block.add(pulley(x, Y_HORNI, C_FIXED), rod(new Vector3(x, Y_HORNI + R_K, 0), new Vector3(x, yHang, 0), 0.03, C_FIXED));
        }
        for (let k = 0; k < pp.volne; k++) {
          const g = pulley(-0.4 + 0.3 * k, CRATE_H + PULLEY_T / 2, C_MOVABLE);
          g.rotation.x = Math.PI / 2;
          lower.add(g);
        }
        return;
      }
      // Extra fixed pulleys hang aside; the rope does not run through them.
      const used = Math.floor((n + 1) / 2);
      for (let k = 0; k < pp.pevne - used; k++) {
        const x = xLana(0, n) - 0.45 - 0.3 * k;
        block.add(pulley(x, Y_HORNI, C_FIXED), rod(new Vector3(x, Y_HORNI + 0.13, 0), new Vector3(x, yHang, 0), 0.03, C_FIXED));
      }
      // Upper block hung on the trolley.
      block.add(at(box(2 * R_K * n + 0.3, 0.08, 0.14, C_FIXED), -0.15, Y_HORNI + 0.2, 0));
      block.add(rod(new Vector3(-0.15, Y_HORNI + 0.24, 0), new Vector3(-0.15, yHang, 0), 0.03, C_FIXED));
      // Lower block on the crate.
      if (n >= 2) lower.add(at(box(2 * R_K * n + 0.1, 0.08, 0.14, C_MOVABLE), -0.15, YD0 - 0.2, 0));
      lower.add(rod(new Vector3(-0.15, CRATE_H, 0), new Vector3(-0.15, n >= 2 ? YD0 - 0.2 : YD0, 0), 0.03, C_FIXED));
      // Supporting ropes (placed by pose()).
      for (let i = 0; i < n; i++) {
        const x = xLana(i, n);
        const mesh = rod(new Vector3(x, YD0, 0), new Vector3(x, Y_HORNI, 0), ROPE_R, PAL.rope);
        block.add(mesh);
        ropes.push({ mesh, x });
      }
      // Pulleys between neighbouring ropes: odd n → fixed end at the bottom, even n → at the top.
      const upper = (x: number) => block.add(pulley(x, Y_HORNI, C_FIXED), ...cheeks(x, Y_HORNI, 0.2, C_FIXED));
      for (let i = 0; i < n - 1; i++) {
        const xc = xLana(i, n) + R_K;
        if (i % 2 === 0 === (n % 2 === 1)) upper(xc);
        else lower.add(pulley(xc, YD0, C_MOVABLE), ...cheeks(xc, YD0, -0.2, C_MOVABLE));
      }
      // The last fixed pulley carries the pulled end.
      const xl = xLana(n - 1, n);
      upper(xl + R_K);
      zacX = xl + 2 * R_K;
      // Fixed rope end.
      const end = ball(0.06, PAL.red);
      if (n % 2 === 1) lower.add(at(end, xLana(0, n), YD0, 0));
      else {
        const x0 = xLana(0, n);
        block.add(at(end, x0, Y_HORNI, 0), rod(new Vector3(x0, Y_HORNI, 0), new Vector3(x0, Y_HORNI + 0.17, 0), 0.025, C_FIXED));
      }
    }

    // ----- pose: trolley position, hook lift, second rope, coil -----
    let tx = X_START; // trolley (and crate) x
    let lift = 0; // hook (and crate) above the low side [m]
    let pulled = 0; // hoist rope pulled [m]
    let tagReach = 0; // 0 = second rope not there, 0..1 thrown, 1 = tied to the trolley
    let landed = false;
    const a = new Vector3();
    const b = new Vector3();
    function pose(): void {
      trolley.position.set(tx - 0.15, Y_BREVNO, 0);
      block.position.x = tx;
      lower.position.y = FLOOR_Y + lift;
      const crateY = FLOOR_Y + lift;
      crateG.position.set(tx, crateY, 0);
      for (const rp of ropes) alignBetween(rp.mesh, a.set(rp.x, FLOOR_Y + lift + YD0, 0), b.set(rp.x, Y_HORNI, 0));
      // Pulled end of the hoist rope and the pulling force.
      const zac = b.set(tx + zacX, Y_HORNI, 0);
      haul.visible = valid;
      sipF.visible = lblF.visible = valid;
      if (valid) {
        alignBetween(haul, zac, RUKA);
        const dir = RUKA.clone().sub(zac).normalize();
        const len = kladkySila(v, n) / 1000;
        // In front of the castaways (z +0.35) so the arrow does not run through them.
        const from = RUKA.clone().setZ(0.35);
        sipF.set(from, dir.clone().multiplyScalar(len));
        lblF.position.copy(from).addScaledVector(dir, len).add(new Vector3(0.25, 0, 0));
      }
      // Second rope: thrown from the third castaway's hands to the trolley.
      tag.visible = tagReach > 0;
      tagCoil.visible = tagReach <= 0;
      if (tagReach > 0) {
        const hook = a.set(tx + 0.15, Y_BREVNO - 0.12, 0);
        alignBetween(tag, RUKA3, b.copy(RUKA3).lerp(hook, tagReach).add(new Vector3(0, 0.6 * Math.sin(Math.PI * tagReach) * (tagReach < 1 ? 1 : 0), 0)));
      }
      // Coil of the hoist rope grows as the team pulls.
      const hc = 0.02 + 0.03 * pulled;
      coil.scale.y = hc;
      coil.position.y = COIL.y + hc / 2;
      coilRing.position.set(COIL.x, COIL.y + hc - 0.01, COIL.z);
      alignBetween(tail, tailMid, a.set(COIL.x - 0.12, COIL.y + hc, COIL.z));
      const from = a.set(tx + 0.95, crateY + CRATE_H / 2 + 0.3, 0.5);
      sipG.set(from, b.set(0, -fg / 2500, 0));
      lblG.position.set(from.x + 0.3, from.y - fg / 5000, from.z);
      sipG.visible = lblG.visible = !landed; // after set(), which shows the arrow again
    }
    const setHook = (y: number) => {
      lift = y;
      pulled = n * Math.min(y, H);
      pose();
    };
    function idle(): void {
      tl.cancel();
      build(p);
      tx = X_START;
      tagReach = 0;
      landed = false;
      setHook(0);
    }

    // ----- controls -----
    const nText = (pp: KladkyParams) =>
      kladkyPlatne(pp)
        ? `→ břemeno visí na <b>${kladkyN(pp)}</b> nosných lanech`
        : `<span class="tone-warn">→ takhle lano navléknout nejde</span>`;
    const slP = slider({
      label: "Pevné kladky na vozíku",
      min: KLADKY.PEVNE_MIN,
      max: KLADKY.PEVNE_MAX,
      step: 1,
      value: p.pevne,
      format: (x) => `<b>${x}</b>`,
      onInput: (x) => ctx.setParams({ ...p, pevne: x }),
    });
    const slV = slider({
      label: "Volné kladky na bedně",
      min: KLADKY.VOLNE_MIN,
      max: KLADKY.VOLNE_MAX,
      step: 1,
      value: p.volne,
      format: (x) => `<b>${x}</b>`,
      onInput: (x) => ctx.setParams({ ...p, volne: x }),
    });
    const nNote = note(nText(p));
    const controls = h("div", { class: "ctl-group" }, slP.el, slV.el, nNote.el);

    const tl = new Timeline();
    let lastLive = "";
    const live = (s: string) => {
      if (s !== lastLive) ctx.live(s, "work");
      lastLive = s;
    };

    idle();

    return {
      camera: { position: [-0.4, 5.0, 11.5], target: [0.4, 2.9, 0], fov: 45, minDistance: 5, maxDistance: 18 },
      controls,
      info: () =>
        taskHtml({
          story:
            "Při havárii vypadla z letadla nouzová bedna a skončila na dně rokle mezi dvěma kopci. Kladkostroj visí na vozíku " +
            "na břevně přes rokli – bednu jím vytáhnete nahoru a druhým lanem ji přetáhnete k sobě.",
          given: [
            { label: "hmotnost bedny", value: q("m", f0(v.m), "kg") },
            { label: "tíhové zrychlení", value: q("g", gText(v.g), "N/kg") },
            { label: "největší síla týmu", value: q("F", f0(v.fmax), "N", "max") },
            { label: "volné lano, které můžete přitáhnout", value: q("s", f0(v.lano), "m", "max") },
            { label: "hloubka rokle", value: q("h", f1(H), "m") },
          ],
          goal: `Vytáhněte bednu ze dna rokle o <b>${nu(f1(H), "m")}</b> až k okraji, aby ji šlo přetáhnout k vám.`,
          hint: v.hard ? undefined : "Každá volná kladka potřebuje nad sebou pevnou kladku.",
        }),
      setParams(np) {
        const changed = np.pevne !== p.pevne || np.volne !== p.volne;
        p = np;
        slP.set(p.pevne);
        slV.set(p.volne);
        nNote.set(nText(p));
        if (!tl.running) {
          build(p);
          pose();
        }
        if (!changed) return;
        if (!kladkyPlatne(p))
          ctx.live("Každá volná kladka potřebuje nad sebou pevnou kladku, přes kterou lano vede zpět nahoru. Přidejte pevnou kladku.", "warn");
        else if (p.pevne > p.volne + 1) ctx.live("Pozor: navíc přidaná pevná kladka jen mění směr lana – sílu nezmenší.", "warn");
        else ctx.live("Sestava je připravená. Zkuste bednu zvednout.", "neutral");
      },
      setLocked(locked) {
        slP.setDisabled(locked);
        slV.setDisabled(locked);
      },
      play(o, pp) {
        tl.cancel();
        build(pp);
        tx = X_START;
        tagReach = 0;
        landed = false;
        setHook(0);
        lastLive = "";
        if (o.result === "neplatne") return tl.run([]);
        if (o.result === "sila")
          return tl.run([
            { dur: KLADKY.JITTER, tick: (_s, t) => setHook(0.03 * Math.abs(Math.sin(30 * t))) },
            { dur: 0, tick: () => setHook(0) },
          ]);
        const up = {
          dur: o.lift / KLADKY.SPEED,
          tick: (s: number) => {
            const y = o.lift * s;
            setHook(y);
            live(`Zvedáme… bedna je ve výšce ${f2(y)}&nbsp;m, přitaženo ${f1(n * y)}&nbsp;m lana`);
          },
        };
        if (o.result === "lano") return tl.run([up]);
        return tl.run([
          up,
          {
            dur: KLADKY.ZAVES,
            tick: (s) => {
              live("Bedna je ve výšce vašeho okraje! Házíme na vozík druhé lano…");
              tagReach = s;
              setHook(H + CLEAR * s);
            },
          },
          {
            dur: KLADKY.PRETAH,
            tick: (s) => {
              live("Přetahujeme vozík s bednou po břevně přes rokli…");
              // Ease in and out: the team starts pulling slowly and stops the crate above its ledge.
              tx = X_START + (X_END - X_START) * (s * s * (3 - 2 * s));
              pose();
            },
          },
          {
            dur: KLADKY.POLOZ,
            tick: (s) => {
              live("Spouštíme bednu na váš okraj…");
              setHook(H + CLEAR * (1 - s));
              if (s >= 1) {
                landed = true;
                pose();
              }
            },
          },
        ]);
      },
      showEnd(o, pp) {
        tl.cancel();
        build(pp);
        const ok = o.result === "ok";
        tx = ok ? X_END : X_START;
        tagReach = ok ? 1 : 0;
        landed = ok;
        setHook(o.result === "lano" || ok ? o.lift : 0);
      },
      reset: idle,
      update(dt) {
        tl.update(dt);
      },
      graph(gp) {
        const Fg = fg / 1000;
        const nl = v.lano / H;
        return {
          title: "Potřebná síla a počet nosných lan",
          xtitle: "počet nosných lan &nbsp; <i>n</i>",
          ytitle: "potřebná síla &nbsp; <i>F</i>/kN",
          xmin: 0,
          xmax: KLADKY.N_MAX + 0.5,
          ymin: 0,
          series: [
            { kind: "line", color: GC.lightBlue, width: 2, label: "potřebná síla <i>F</i> = <i>F</i><sub>g</sub> : <i>n</i>", points: sample((x) => Fg / x, 1, KLADKY.N_MAX, 0.05) },
            {
              kind: "dots",
              color: GC.blue,
              radius: 4,
              label: "síla pro 1, 2, 3 … nosných lan",
              points: Array.from({ length: KLADKY.N_MAX }, (_, k): [number, number] => [k + 1, kladkySila(v, k + 1) / 1000]),
            },
            { kind: "line", color: GC.green, width: 3, label: "největší síla vašeho týmu", points: [[0.5, v.fmax / 1000], [KLADKY.N_MAX + 0.5, v.fmax / 1000]] },
            { kind: "line", color: GC.purple, width: 3, label: "hranice lana – víc nosných lan už lano nedovolí", points: [[nl, 0], [nl, Fg]] },
            { kind: "dots", color: GC.orange, radius: 7, label: "vaše nastavení", points: kladkyPlatne(gp) ? [[kladkyN(gp), kladkySila(v, kladkyN(gp)) / 1000]] : [] },
          ],
        };
      },
      dispose() {
        tl.cancel();
      },
    };
  },
};
