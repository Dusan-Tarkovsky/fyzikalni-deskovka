// Stanoviště 4 – Kladky a kladkostroje: scene, controls, graph and notes (rules: shared/stations/kladky.ts).
// The island terrain carves the ravine (plateau y = 3.1, floor y ≈ 0 for |x| < 1.4, see world.ts SITE_SHAPES); the
// station adds crisp rock walls near the apparatus, rubble, a beam on two A-frames across the ravine, the crate on the
// floor, the pulley block hanging from the beam and the team on the right ledge.
import { Group, Vector3, type Mesh, type Object3D } from "three";
import { f1, f2 } from "../../shared/format";
import { kladky, KLADKY, kladkyN, kladkyPlatne, kladkySila, type KladkyOutcome, type KladkyParams, type KladkyVariant } from "../../shared/stations/kladky";
import { Arrow, PAL, alignBetween, at, ball, box, crate, cyl, disposeTree, label, pebbles, person, rng, rock, rod } from "../render/kit";
import { note, slider } from "../ui/controls";
import { h } from "../ui/dom";
import { GC, sample } from "../ui/graph";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const H = KLADKY.H;
const CRATE_W = 1.4;
const CRATE_H = 0.7;
const CRATE_D = 0.9;
const LEDGE_Y = 3.1; // top of the grass on both cliffs
const Y_BREVNO = 4.75; // beam axis
const Y_HORNI = 4.3; // centres of the fixed pulleys
const R_K = 0.11; // pulley radius = half the rope spacing
const PULLEY_T = 0.08;
const ROPE_R = 0.02;
const TYM_X = 3.2;
const TYM2_X = 3.75;
const PERSON_H = 1.35;
const COIL = new Vector3(4.2, LEDGE_Y, 0.6);
const CRATE_X_END = 2.05; // crate on the right ledge after a success

const C_CLIFF = 0x8c8073;
const C_CLIFF2 = 0x7a6e61;
const C_FLOOR = 0x7d7468;
const C_RIM = 0x62a944;
/** Rock wall blocks: from the ravine edge outwards over the terrain's wall slope, top just above the plateau. */
const WALL_X0 = 1.4;
const WALL_X1 = 2.7;
const WALL_TOP = LEDGE_Y + 0.02;
const WALL_Z0 = -8;
const WALL_Z1 = 8;
const C_WOOD = 0x80542e;
const C_FIXED = 0x59596a;
const C_MOVABLE = 0x8c8c99;
const C_AXLE = 0x2f2f35;

/** x of supporting rope i (legacy x_lana). */
const xLana = (i: number, n: number) => (i - (n - 1) / 2) * 2 * R_K - 0.15;
/** Lower pulley centres above the crate bottom. */
const YD0 = CRATE_H + 0.45;

const sHand = PERSON_H / 1.7;
/** The front castaway's hands (kit person, reach pose, turned to face −x). */
const RUKA = new Vector3(TYM_X - 0.45 * sHand, LEDGE_Y + 1.25 * sHand, 0);
const RUKA2 = new Vector3(TYM2_X - 0.45 * sHand, LEDGE_Y + 1.25 * sHand, 0);

export const kladkyClient: StationClient<KladkyVariant, KladkyParams, KladkyOutcome> = {
  def: kladky,
  actionLabel: "Táhnout",
  idleStatus: "Zvolte počet pevných a volných kladek a zkuste bednu vytáhnout.",
  runningStatus: () => "Táhneme…",
  graphText: `<h4>Jak číst graf</h4>
<ul>
<li>Na vodorovné ose je počet nosných lan <b>n</b>, na svislé ose potřebná tažná síla <b>F</b> v kilonewtonech, 1 kN = 1000 N.</li>
<li><b style="color:${GC.blue}">Modré body</b> ukazují sílu pro 1, 2, 3 … nosných lan. Křivka mezi nimi je <b>hyperbola</b> – síla a počet lan jsou <b>nepřímo úměrné</b>: dvakrát víc lan = poloviční síla.</li>
<li><b style="color:${GC.green}">Zelená čára</b> je síla vašeho týmu. Body <b>pod</b> zelenou čarou tým utáhne.</li>
<li><b style="color:${GC.purple}">Fialová svislá čára</b> ukazuje, kolik nosných lan nejvýše dovolí délka vašeho lana: s = n · h. Vpravo od ní lano nestačí.</li>
<li><b style="color:${GC.orange}">Oranžový bod</b> je vaše aktuální nastavení. Vyhovuje jen pásmo pod zelenou čarou a vlevo od fialové.</li>
</ul>`,
  theory: `<h3>Zápis do sešitu: Kladky a kladkostroje</h3>
<h4>1. Pevná kladka</h4>
<p>Je upevněná na místě a otáčí se kolem pevné osy. <b>Mění jen směr síly</b>, velikost ne: F = F<sub>g</sub>.<br>
Výhoda: můžeme táhnout dolů a pomáhat si vlastní vahou.</p>
<h4>2. Volná kladka</h4>
<p>Pohybuje se spolu s břemenem. Břemeno visí na <b>dvou</b> lanech, každé nese polovinu: F = F<sub>g</sub> : 2.</p>
<h4>3. Kladkostroj</h4>
<p>Spojení pevných a volných kladek. Je-li břemeno zavěšeno na <b>n nosných lanech</b>, potřebujeme sílu</p>
<p class="formula">F = F<sub>g</sub> : n = m · g : n</p>
<p>Nosná lana počítáme jen ta, která vedou k volným kladkám nebo k břemenu – ne konec, za který táhneme.</p>
<h4>4. Něco za něco</h4>
<p>Kladkostroj ušetří sílu, ale ne práci. Když zvedneme břemeno o výšku h, musíme přitáhnout lano délky</p>
<p class="formula">s = n · h</p>
<p>Síla je n-krát menší, dráha n-krát delší. Práce W = F · s zůstává stejná jako bez kladek: W = F<sub>g</sub> · h.</p>
<h4>5. Příklad</h4>
<p>Bedna m = 150 kg, g = 10 N/kg, F<sub>g</sub> = 1500 N, h = 3 m, kladkostroj se 4 nosnými lany:<br>
F = 1500 N : 4 = <b>375 N</b>, &nbsp; s = 4 · 3 m = <b>12 m</b> lana, &nbsp; W = 375 N · 12 m = 4500 J = 1500 N · 3 m.</p>
<h4>6. Ve skutečnosti</h4>
<p>Kladky mají tření a lano i kladky něco váží, proto je skutečná síla o něco <b>větší</b> než F<sub>g</sub> : n.<br>
Kladkostroje najdeme u jeřábů, na lodích, v horolezectví nebo v tělocvičnách u posilovacích strojů.</p>`,

  create(ctx) {
    const v = ctx.variant;
    const fg = v.m * v.g;
    let p: KladkyParams = kladky.defaultParams(v);
    const root = ctx.root;

    // ----- ravine walls near the apparatus (hide the terrain's one-cell slope), rocks on the walls and the floor -----
    const wallH = WALL_TOP + 0.3;
    for (const side of [-1, 1]) {
      const wall = box(WALL_X1 - WALL_X0, wallH, WALL_Z1 - WALL_Z0, C_CLIFF);
      wall.position.set((side * (WALL_X0 + WALL_X1)) / 2, WALL_TOP - wallH / 2, (WALL_Z0 + WALL_Z1) / 2);
      const strata = box(0.02, 0.18, WALL_Z1 - WALL_Z0 - 0.02, C_CLIFF2);
      strata.position.set(side * (WALL_X0 - 0.005), 1.7, (WALL_Z0 + WALL_Z1) / 2);
      // Grass on the rim, matching the island's plateau colour, so the wall tops blend into the terrain.
      const cap = box(WALL_X1 - WALL_X0 + 0.02, 0.04, WALL_Z1 - WALL_Z0 + 0.02, C_RIM);
      cap.position.set((side * (WALL_X0 + WALL_X1)) / 2, WALL_TOP, (WALL_Z0 + WALL_Z1) / 2);
      root.add(wall, strata, cap);
    }
    // Gravel floor of the ravine (the terrain floor lies at y = −0.02).
    root.add(at(box(2 * WALL_X0, 0.04, WALL_Z1 - WALL_Z0, C_FLOOR), 0, -0.015, (WALL_Z0 + WALL_Z1) / 2));
    const r = rng(404);
    for (let k = 0; k < 14; k++)
      for (const side of [-1, 1]) {
        const rad = 0.15 + 0.1 * r();
        const s = rock(rad * 1.2, rad, rad * 1.1, 40 + k * 2 + (side > 0 ? 1 : 0), r() < 0.5 ? C_CLIFF2 : 0x857a6c);
        s.position.set(side * (1.4 + 0.1 * r() - rad * 0.35), 0.2 * k + 0.1, -1.8 + 3.6 * r());
        root.add(s);
      }
    // A rubble slope along the back of the gorge floor.
    for (let k = 0; k < 10; k++) {
      const s = rock(0.25 + 0.2 * r(), 0.2 + 0.25 * r(), 0.25 + 0.15 * r(), 90 + k, k % 2 ? C_CLIFF2 : C_CLIFF);
      s.position.set(-1.1 + 2.2 * r(), s.position.y, -3.2 - 1.8 * r());
      root.add(s);
    }
    for (let k = 0; k < 8; k++) {
      const x = -1.0 + 2.0 * r();
      const z = -1.5 + 3 * r();
      if (Math.abs(x) < 0.85 && Math.abs(z) < 0.6) continue; // keep the crate's spot clear
      root.add(at(rock(0.1 + 0.12 * r(), 0.08 + 0.08 * r(), 0.1 + 0.1 * r(), 60 + k, C_CLIFF2), x, 0, z));
    }
    root.add(pebbles(17, 30, -1.2, 1.2, 0.8, 5, (x, z) => Math.abs(x) < 0.85 && z < 1));

    // ----- beam on two A-frames (legs wide apart in z so the crate passes between them onto the ledge) -----
    for (const [x0, x1] of [
      [-1.7, -1.5],
      [1.9, 1.7],
    ] as const) {
      const top = new Vector3(x1, Y_BREVNO, 0);
      for (const z of [-1.3, 1.3]) root.add(rod(new Vector3(x0, LEDGE_Y - 0.05, z), top, 0.08, C_WOOD, 7));
    }
    root.add(rod(new Vector3(-1.8, Y_BREVNO, 0), new Vector3(2.0, Y_BREVNO, 0), 0.1, C_WOOD, 8));

    // ----- the team on the right ledge, the rope coil behind them -----
    const p1 = person({ shirt: 0xd95933, height: PERSON_H, reach: true });
    const p2 = person({ shirt: 0x3373cc, height: PERSON_H, reach: true });
    p1.position.set(TYM_X, LEDGE_Y, 0);
    p2.position.set(TYM2_X, LEDGE_Y, 0);
    p1.rotation.y = p2.rotation.y = Math.PI; // facing the gorge (−x)
    root.add(p1, p2);
    const coil = cyl(0.25, 1, PAL.rope, 12);
    coil.position.copy(COIL);
    root.add(coil);
    const coilRing = cyl(0.27, 0.03, 0xb89b5c, 12);
    root.add(coilRing);
    root.add(rod(RUKA, RUKA2, ROPE_R, PAL.rope));
    const tailMid = new Vector3(3.6, 3.45, 0.45);
    root.add(rod(RUKA2, tailMid, ROPE_R, PAL.rope));
    const tail = rod(tailMid, COIL, ROPE_R, PAL.rope);
    root.add(tail);

    // ----- crate -----
    const crateG = crate(CRATE_W, CRATE_H, CRATE_D, 0x99662f);
    root.add(crateG);

    // ----- force arrows -----
    const sipG = new Arrow(PAL.red, 0.04);
    const lblG = label("F_{g}", { size: 0.4, color: "#c0281e", background: null });
    const sipF = new Arrow(0x1a991a, 0.04);
    const lblF = label("F", { size: 0.4, color: "#007300", background: null });
    root.add(sipG, lblG, sipF, lblF);

    // ----- pulley block, rebuilt from the set-up -----
    let block = new Group();
    let lower = new Group(); // moves with the hook (lower pulleys, lower block, hook rod)
    let ropes: { mesh: Mesh; x: number }[] = [];
    let built = "";
    let n = 1;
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
      const yHang = Y_BREVNO - 0.06;
      if (!kladkyPlatne(pp)) {
        // The pulleys only lie ready: fixed ones hung on the beam, movable ones on the crate; no rope can be threaded.
        for (let k = 0; k < pp.pevne; k++) {
          const x = -0.6 + 0.3 * k;
          block.add(pulley(x, Y_HORNI, C_FIXED), rod(new Vector3(x, Y_HORNI + R_K, 0), new Vector3(x, yHang, 0), 0.03, C_FIXED));
        }
        for (let k = 0; k < pp.volne; k++) {
          const g = pulley(-0.4 + 0.3 * k, CRATE_H + PULLEY_T / 2, C_MOVABLE);
          g.rotation.x = Math.PI / 2;
          lower.add(g);
        }
        sipF.visible = lblF.visible = false;
        return;
      }
      // Extra fixed pulleys hang aside; the rope does not run through them.
      const used = Math.floor((n + 1) / 2);
      for (let k = 0; k < pp.pevne - used; k++) {
        const x = xLana(0, n) - 0.45 - 0.3 * k;
        block.add(pulley(x, Y_HORNI, C_FIXED), rod(new Vector3(x, Y_HORNI + 0.13, 0), new Vector3(x, yHang, 0), 0.03, C_FIXED));
      }
      // Upper block hung on the beam.
      block.add(at(box(2 * R_K * n + 0.3, 0.08, 0.14, C_FIXED), -0.15, Y_HORNI + 0.2, 0));
      block.add(rod(new Vector3(-0.15, Y_HORNI + 0.24, 0), new Vector3(-0.15, yHang, 0), 0.03, C_FIXED));
      // Lower block on the crate.
      if (n >= 2) lower.add(at(box(2 * R_K * n + 0.1, 0.08, 0.14, C_MOVABLE), -0.15, YD0 - 0.2, 0));
      lower.add(rod(new Vector3(-0.15, CRATE_H, 0), new Vector3(-0.15, n >= 2 ? YD0 - 0.2 : YD0, 0), 0.03, C_FIXED));
      // Supporting ropes.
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
      // Fixed rope end.
      const end = ball(0.06, PAL.red);
      if (n % 2 === 1) lower.add(at(end, xLana(0, n), YD0, 0));
      else {
        const x0 = xLana(0, n);
        block.add(at(end, x0, Y_HORNI, 0), rod(new Vector3(x0, Y_HORNI, 0), new Vector3(x0, Y_HORNI + 0.17, 0), 0.025, C_FIXED));
      }
      // Pulled end to the team's hands.
      const zac = new Vector3(xl + 2 * R_K, Y_HORNI, 0);
      block.add(rod(zac, RUKA, ROPE_R, PAL.rope));
      const dir = RUKA.clone().sub(zac).normalize();
      const len = kladkySila(v, n) / 1000;
      // In front of the castaways (z +0.35) so the arrow does not run through them.
      const from = RUKA.clone().setZ(0.35);
      sipF.set(from, dir.clone().multiplyScalar(len));
      sipF.visible = lblF.visible = true;
      lblF.position.copy(from).addScaledVector(dir, len).add(new Vector3(0.25, 0, 0));
    }

    // ----- pose: hook lift, crate position, coil -----
    let lift = 0; // hook (and crate while hooked) above the start [m]
    let crateX = 0;
    let crateY = 0;
    let detached = false;
    let pulled = 0; // rope pulled [m]
    const a = new Vector3();
    const b = new Vector3();
    function pose(): void {
      if (!detached) {
        crateX = 0;
        crateY = lift;
      }
      crateG.position.set(crateX, crateY, 0);
      lower.position.y = lift;
      for (const rp of ropes) alignBetween(rp.mesh, a.set(rp.x, YD0 + lift, 0), b.set(rp.x, Y_HORNI, 0));
      const hc = 0.02 + 0.03 * pulled;
      coil.scale.y = hc;
      coil.position.y = COIL.y + hc / 2;
      coilRing.position.set(COIL.x, COIL.y + hc - 0.01, COIL.z);
      alignBetween(tail, tailMid, a.set(COIL.x - 0.12, COIL.y + hc, COIL.z));
      const from = a.set(crateX + 0.95, crateY + CRATE_H / 2 + 0.3, 0.5);
      sipG.set(from, b.set(0, -fg / 2500, 0));
      lblG.position.set(from.x + 0.3, from.y - fg / 5000, from.z);
      sipG.visible = lblG.visible = !detached; // after set(), which shows the arrow again
    }
    const setHook = (y: number) => {
      lift = y;
      pulled = n * y;
      pose();
    };
    function idle(): void {
      tl.cancel();
      build(p);
      detached = false;
      setHook(0);
    }

    // ----- controls -----
    const nText = (pp: KladkyParams) =>
      kladkyPlatne(pp)
        ? `→ břemeno visí na <b>${kladkyN(pp)}</b> nosných lanech`
        : `<span class="tone-warn">→ takhle lano navléknout nejde</span>`;
    const slP = slider({
      label: "Pevné kladky na břevně",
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
    const live = (y: number) => {
      const s = `Táhneme… bedna je ve výšce ${f2(y)} m, přitaženo ${f1(n * y)} m lana`;
      if (s !== lastLive) ctx.live(s, "work");
      lastLive = s;
    };

    idle();

    return {
      camera: { position: [-0.75, 3.6, 9.3], target: [0.6, 2.4, 0], fov: 45, minDistance: 5, maxDistance: 16 },
      controls,
      info: () =>
        `Hmotnost bedny: <b>${v.m} kg</b>, &nbsp; g = ${v.g} N/kg<br>` +
        `Největší síla, kterou tým udrží: <b>${v.fmax} N</b><br>` +
        `Volné lano, které můžete přitáhnout: <b>${v.lano} m</b><br>` +
        `Bednu je třeba zvednout do výšky <b>h = ${f1(H)} m</b> na římsu.`,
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
        else ctx.live("Sestava je připravená. Zkuste bednu vytáhnout.", "neutral");
      },
      setLocked(locked) {
        slP.setDisabled(locked);
        slV.setDisabled(locked);
      },
      play(o, pp) {
        tl.cancel();
        build(pp);
        detached = false;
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
            live(y);
          },
        };
        if (o.result === "lano") return tl.run([up]);
        return tl.run([
          up,
          {
            dur: KLADKY.PRESUN,
            tick: (u) => {
              detached = true;
              crateX = CRATE_X_END * u;
              crateY = H + 0.1 * u + 0.3 * Math.sin(Math.PI * u);
              pose();
            },
          },
        ]);
      },
      showEnd(o, pp) {
        tl.cancel();
        build(pp);
        detached = o.result === "ok";
        crateX = detached ? CRATE_X_END : 0;
        crateY = detached ? H + 0.1 : 0;
        setHook(o.result === "lano" || o.result === "ok" ? o.lift : 0);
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
          xtitle: "počet nosných lan n",
          ytitle: "F [kN]",
          xmin: 0,
          xmax: KLADKY.N_MAX + 0.5,
          ymin: 0,
          series: [
            { kind: "line", color: GC.lightBlue, width: 2, label: "potřebná síla F = F<sub>g</sub> : n", points: sample((x) => Fg / x, 1, KLADKY.N_MAX, 0.05) },
            {
              kind: "dots",
              color: GC.blue,
              radius: 4,
              label: "síla pro 1, 2, 3 … nosných lan",
              points: Array.from({ length: KLADKY.N_MAX }, (_, k): [number, number] => [k + 1, Fg / (k + 1)]),
            },
            { kind: "line", color: GC.green, width: 3, label: "největší síla vašeho týmu", points: [[0.5, v.fmax / 1000], [KLADKY.N_MAX + 0.5, v.fmax / 1000]] },
            { kind: "line", color: GC.purple, width: 3, label: "hranice lana – víc nosných lan už lano nedovolí", points: [[nl, 0], [nl, Fg]] },
            { kind: "dots", color: GC.orange, radius: 7, label: "vaše nastavení", points: kladkyPlatne(gp) ? [[kladkyN(gp), Fg / kladkyN(gp)]] : [] },
          ],
        };
      },
      dispose() {
        tl.cancel();
      },
    };
  },
};
