// Stanoviště 2 – Hydraulický zvedák: scene, controls, graph and notes (rules: shared/stations/hydraulika.ts).
// The radio is wedged under a riveted fuselage sheet that rests on the big piston (S2) and a stone; the team pumps
// the small piston (S1) on the left. Both cylinders are drawn with radius 2·√(S/π) (2× enlarged, as in the original).
import { Group, Mesh, Scene, Vector3 } from "three";
import { f0, f1, f2, smoothstep } from "../../shared/format";
import {
  hydraulika,
  HYDRAULIKA,
  hydraulikaF2,
  hydraulikaPerStroke,
  hydraulikaPomer,
  hydraulikaPomerMax,
  type HydraulikaOutcome,
  type HydraulikaParams,
  type HydraulikaVariant,
} from "../../shared/stations/hydraulika";
import { Arrow, PAL, at, beach, box, cyl, environment, label, mat, pebbles, rock, rod } from "../render/kit";
import { slider } from "../ui/controls";
import { h } from "../ui/dom";
import { GC, sample } from "../ui/graph";
import { Timeline, type Step } from "./anim";
import type { StationClient } from "./types";

const X1 = -1.6; // small cylinder (pump)
const Y1_TOP = 0.7; // small piston at rest
const SHELL1_H = 0.72;
const STROKE = 0.25; // visual small-piston travel per stroke
const X2 = 0.6; // big cylinder under the sheet
const Y_TOP = 0.22; // underside of the sheet at rest
const SHELL2_H = 0.21;
const FLUID2_TOP = 0.06; // big-cylinder fluid level at rest; the piston head and its ram sit on it
const HEAD2_H = 0.03;
const SHEET_T = 0.08;
const SHEET_X = 1.1;
const RADIO_X = 1.6;
const RADIO_Z_END = 1.3;
const PIPE_Y = 0.04;

/** Visual piston radius (2× enlarged so small pistons are visible), S in cm². */
const rv = (S: number) => (2 * Math.sqrt(S / Math.PI)) / 100;

const GLASS = mat(0x9aa0a6, { opacity: 0.35 });
const FLUID = mat(0x3373f2, { opacity: 0.7 });
const STEEL = 0xbfbfc7;

/** Unit cylinder (r = 1, height 1, base at y = 0) scaled per frame. */
function unitCyl(m: Parameters<typeof cyl>[2], seg: number, shadow = true): Mesh {
  const c = cyl(1, 1, m, seg);
  c.geometry.translate(0, 0.5, 0);
  c.castShadow = shadow;
  return c;
}
function setCyl(c: Mesh, x: number, y0: number, r: number, hgt: number): void {
  c.position.set(x, y0, 0);
  c.scale.set(r, Math.max(1e-4, hgt), r);
}

export const hydraulikaClient: StationClient<HydraulikaVariant, HydraulikaParams, HydraulikaOutcome> = {
  def: hydraulika,
  actionLabel: "Pumpovat",
  idleStatus: "Nastavte plochy obou pístů a stiskněte Pumpovat.",
  runningStatus: (o) => (o.result === "sila" ? "Tým se opírá do pumpy ze všech sil…" : "Pumpujeme…"),
  graphText: `<h4>Jak číst graf</h4>
<ul>
<li><b style="color:${GC.blue}">Modrá křivka</b> – jakou sílu musíte vyvinout na malý píst při daném poměru ploch S<sub>2</sub> : S<sub>1</sub>.</li>
<li><b style="color:${GC.green}">Zelená čára</b> – největší síla vašeho týmu. Vlevo od průsečíku je síla příliš velká.</li>
<li><b style="color:${GC.purple}">Fialová čára</b> – největší poměr, při kterém ještě stihnete plech zvednout o potřebný kus. Vpravo od ní je zdvih příliš malý.</li>
<li><b style="color:${GC.orange}">Oranžový bod</b> – vaše nastavení.</li>
</ul>
<p>Potřebná síla a poměr ploch jsou <b>nepřímo úměrné</b>: když poměr S<sub>2</sub> : S<sub>1</sub> zvětšíme 2×, potřebná síla se 2× zmenší.
Tým uspěje, když je bod <b>pod zelenou čarou</b> a zároveň <b>vlevo od fialové</b>.</p>`,
  theory: `<h3>Zápis do sešitu: Hydraulické zařízení</h3>
<h4>1. Tlak</h4>
<p>Tlak vyjadřuje, jak velká síla působí na jednotku plochy.<br>
<span class="formula">p = F : S</span> &nbsp; [Pa = N/m<sup>2</sup>]<br>
Čím menší plocha, tím větší tlak při stejné síle (jehla, nůž).</p>
<h4>2. Pascalův zákon</h4>
<p><i>Tlak vyvolaný vnější silou na kapalinu v uzavřené nádobě je ve všech místech kapaliny stejný.</i><br>
Kapalina je téměř nestlačitelná – tlak „přenese“ do všech míst.</p>
<h4>3. Hydraulický lis (zvedák, brzdy)</h4>
<p>Dva válce s písty propojené kapalinou: <b>malý píst</b> (plocha S<sub>1</sub>, síla F<sub>1</sub>) a <b>velký píst</b> (plocha S<sub>2</sub>, síla F<sub>2</sub>).<br>
Tlak pod oběma písty je stejný:</p>
<p class="formula">F<sub>1</sub> : S<sub>1</sub> = F<sub>2</sub> : S<sub>2</sub></p>
<p>Potřebná síla na malém pístu: <span class="formula">F<sub>1</sub> = F<sub>2</sub> · S<sub>1</sub> : S<sub>2</sub></span><br>
→ Kolikrát je velký píst větší než malý, <b>tolikrát menší</b> sílu potřebujeme.<br>
Plochy stačí dosadit ve stejných jednotkách (např. obě v cm<sup>2</sup>) – záleží jen na jejich poměru.</p>
<h4>4. Tíhová síla</h4>
<p class="formula">F<sub>g</sub> = m · g &nbsp;&nbsp; g = 10 N/kg</p>
<h4>5. Zlaté pravidlo mechaniky</h4>
<p><i>Co ušetříme na síle, ztratíme na dráze.</i><br>
Kapalina, kterou vytlačí malý píst, se přelije pod velký píst (objem V = S · h je stejný):<br>
<span class="formula">S<sub>1</sub> · h<sub>1</sub> = S<sub>2</sub> · h<sub>2</sub></span> &nbsp; → &nbsp; <b>h<sub>2</sub> = h<sub>1</sub> · S<sub>1</sub> : S<sub>2</sub></b><br>
Při n pumpnutích: h<sub>2</sub> = n · h<sub>1</sub> · S<sub>1</sub> : S<sub>2</sub><br>
Velký poměr ploch = malá síla, ale malý zdvih. Musíme najít <b>rozumný kompromis</b>.</p>
<h4>6. Řešený příklad</h4>
<p>Auto 900 kg, S<sub>1</sub> = 5 cm<sup>2</sup>, S<sub>2</sub> = 150 cm<sup>2</sup>, jedno pumpnutí h<sub>1</sub> = 0,2 m.<br>
F<sub>2</sub> = 900 · 10 = 9 000 N<br>
F<sub>1</sub> = 9 000 · 5 : 150 = <b>300 N</b><br>
h<sub>2</sub> = 0,2 · 5 : 150 ≈ 0,0067 m ≈ <b>0,7 cm</b> za jedno pumpnutí → na 10 cm je potřeba 15 pumpnutí.</p>
<h4>7. Kde se hydraulika používá</h4>
<p>Hydraulický zvedák v autoservisu, brzdy auta, bagr, lis, zvedací plošina, kadeřnické křeslo.</p>`,

  create(ctx) {
    const v = ctx.variant;
    let p: HydraulikaParams = hydraulika.defaultParams(v);
    let dy1 = 0; // small-piston push-down
    let lift = 0; // big-piston (sheet) lift [m]
    const scene = new Scene();
    environment(scene, { shadowRadius: 7, center: new Vector3(0, 0, -0.5) });
    const sea = beach(scene, {
      seed: 23,
      seaZ: -6,
      palms: [
        [-6.2, -4.6, 3.8],
        [6.8, -4.2, 3.4],
        [-7.4, -1.4, 3.2],
        [5.6, -5.4, 4.1],
      ],
    });
    scene.add(
      pebbles(5, 60, -5, 5, -1.9, 3, (x, z) => (Math.abs(z) < 0.9 && x > -2.3 && x < 2.6) || (Math.abs(z - 1.2) < 0.4 && Math.abs(x - 3) < 0.6)),
    );

    // ----- plane wreck in the background -----
    const hull = 0xe0e3e6;
    const fus = cyl(1.1, 8, hull, 14);
    fus.rotation.z = Math.PI / 2;
    scene.add(at(fus, 0, 0.6, -3.2));
    const nose = cyl(1.1, 1.6, 0xd9dbe0, 14, 0.08);
    nose.rotation.z = -Math.PI / 2 + 0.06;
    scene.add(at(nose, 4.8, 0.65, -3.2));
    const torn = cyl(1.02, 0.06, 0x3a3a3a, 14);
    torn.rotation.z = Math.PI / 2;
    scene.add(at(torn, -4.0, 0.6, -3.2));
    const tornRim = cyl(1.12, 0.18, 0x6a6f75, 7);
    tornRim.rotation.z = Math.PI / 2;
    tornRim.rotation.x = 0.3;
    scene.add(at(tornRim, -3.95, 0.6, -3.2));
    const winTilt = Math.asin(0.45 / 1.1);
    for (let k = 0; k < 9; k++) {
      const w = box(0.28, 0.25, 0.03, 0x26334d);
      w.rotation.x = -winTilt;
      w.position.set(-3.4 + 0.8 * k, 0.6 + 1.115 * Math.sin(winTilt), -3.2 + 1.115 * Math.cos(winTilt));
      scene.add(w);
    }
    // blue livery band along the front of the hull
    const band = box(7.9, 0.08, 0.04, 0x2a5d9e);
    band.rotation.x = -Math.asin(0.15 / 1.1);
    band.position.set(0, 0.75, -3.2 + 1.1 * Math.cos(Math.asin(0.15 / 1.1)) + 0.01);
    scene.add(band);
    const wing = box(3.0, 0.08, 0.7, 0xb3b8bf);
    wing.rotation.z = 0.06;
    wing.rotation.y = 0.12;
    scene.add(at(wing, -1.5, 0.1, -1.6));
    const flap = box(0.8, 0.2, 0.5, 0x8c9199);
    flap.rotation.y = 0.4;
    scene.add(at(flap, 3.0, 0.1, 1.2));

    // ----- radio wedged under the sheet -----
    const radio = new Group();
    radio.add(at(box(0.42, 0.21, 0.3, 0x33522e), 0, 0.105, 0));
    radio.add(at(box(0.3, 0.12, 0.01, 0x1a1a1a), 0, 0.12, 0.155));
    for (const [x, r] of [
      [-0.1, 0.03],
      [0.08, 0.025],
    ]) {
      const k = cyl(r, 0.02, 0xb3b3b3, 8);
      k.rotation.x = Math.PI / 2;
      radio.add(at(k, x, 0.12, 0.165));
    }
    radio.add(at(box(0.1, 0.03, 0.005, mat(0x4dff4d, { emissive: 0x33ff33, emissiveIntensity: 0.8 })), 0, 0.17, 0.161));
    const antenna = cyl(0.008, 0.3, 0x222222, 5);
    antenna.rotation.z = 1.35;
    radio.add(at(antenna, 0.3, 0.19, -0.08));
    scene.add(radio);

    // stone propping the far end of the sheet
    const prop = rock(0.16, 0.125, 0.3, 31, 0x8a8378);
    prop.geometry.computeBoundingBox();
    prop.position.set(2.2, Y_TOP - prop.geometry.boundingBox!.max.y, 0);
    scene.add(prop);

    // ----- big cylinder -----
    const shell2 = unitCyl(GLASS, 16, false);
    const fluid2 = unitCyl(FLUID, 16, false);
    const head2 = unitCyl(STEEL, 16);
    const ram2 = unitCyl(0x8f949b, 12);
    const base2 = unitCyl(0x5d646c, 16);
    scene.add(shell2, fluid2, head2, ram2, base2);

    // ----- riveted fuselage sheet (the load) -----
    const sheet = new Group();
    sheet.add(box(2.4, SHEET_T, 1.1, 0xb8bdc4));
    for (let k = 0; k < 8; k++)
      for (const z of [-0.5, 0.5]) sheet.add(at(cyl(0.015, 0.012, 0x666666, 6), -1.05 + 0.3 * k, SHEET_T / 2 + 0.004, z));
    sheet.add(at(box(0.6, 0.006, 0.3, 0xcc1a1a), 0, SHEET_T / 2 + 0.003, 0));
    scene.add(sheet);

    // ----- small cylinder with the pump -----
    const shell1 = unitCyl(GLASS, 12, false);
    const fluid1 = unitCyl(FLUID, 12, false);
    const piston1 = unitCyl(STEEL, 12);
    const base1 = unitCyl(0x5d646c, 12);
    scene.add(shell1, fluid1, piston1, base1);
    const rod1 = unitCyl(0x4d4d4d, 6);
    rod1.scale.set(0.015, 0.3, 0.015);
    const handle = cyl(0.025, 0.4, 0xcc1a1a, 8);
    handle.rotation.x = Math.PI / 2;
    scene.add(rod1, handle);
    const arrow = new Arrow(PAL.orange, 0.03);
    scene.add(arrow);
    const arrowLabel = label("F_{1}", { size: 0.16, color: "#c05a00" });
    scene.add(arrowLabel);

    // ----- pipe (translucent, the fluid core shows the connection) -----
    scene.add(rod(new Vector3(X1, PIPE_Y, 0), new Vector3(X2, PIPE_Y, 0), 0.035, mat(0x737373, { opacity: 0.45 }), 8));
    scene.add(rod(new Vector3(X1, PIPE_Y, 0), new Vector3(X2, PIPE_Y, 0), 0.02, 0x3373f2, 6));

    const l1 = label("malý píst S_{1}", { size: 0.12 });
    l1.position.set(X1, 0.1, 0.45);
    const l2 = label("velký píst S_{2}", { size: 0.12 });
    l2.position.set(X2, 0.1, 0.75);
    scene.add(l1, l2);

    function geometry(): void {
      const r1 = rv(p.S1);
      const r2 = rv(p.S2);
      const y1 = Y1_TOP - dy1;
      setCyl(base1, X1, 0, r1 + 0.03, 0.02);
      setCyl(shell1, X1, 0.02, r1 + 0.008, SHELL1_H - 0.02);
      setCyl(fluid1, X1, 0.02, r1, y1 - 0.02);
      setCyl(piston1, X1, y1, r1, 0.04);
      rod1.position.set(X1, y1 + 0.04, 0);
      handle.position.set(X1, y1 + 0.34, 0);
      arrow.set(new Vector3(X1, y1 + 0.95, 0), new Vector3(0, -0.5, 0));
      arrowLabel.position.set(X1 + 0.14, y1 + 0.8, 0);

      const fTop = FLUID2_TOP + lift;
      setCyl(base2, X2, 0, r2 + 0.03, 0.01);
      setCyl(shell2, X2, 0.01, r2 + 0.01, SHELL2_H - 0.01);
      setCyl(fluid2, X2, 0.01, r2, fTop - 0.01);
      setCyl(head2, X2, fTop, r2, HEAD2_H);
      setCyl(ram2, X2, fTop + HEAD2_H, Math.min(r2 * 0.55, 0.12), Y_TOP - FLUID2_TOP - HEAD2_H);
      sheet.position.set(SHEET_X, Y_TOP + SHEET_T / 2 + lift, 0);
    }

    // ----- controls -----
    const slS1 = slider({
      label: "Plocha malého pístu (pumpa)",
      min: HYDRAULIKA.S1_MIN,
      max: HYDRAULIKA.S1_MAX,
      step: HYDRAULIKA.S1_STEP,
      value: p.S1,
      format: (s) => `S₁ = <b>${f0(s)} cm²</b>`,
      onInput: (S1) => ctx.setParams({ ...p, S1 }),
    });
    const slS2 = slider({
      label: "Plocha velkého pístu (pod plechem)",
      min: HYDRAULIKA.S2_MIN,
      max: HYDRAULIKA.S2_MAX,
      step: HYDRAULIKA.S2_STEP,
      value: p.S2,
      format: (s) => `S₂ = <b>${f0(s)} cm²</b>`,
      onInput: (S2) => ctx.setParams({ ...p, S2 }),
    });
    const controls = h("div", { class: "ctl-group" }, slS1.el, slS2.el);

    const tl = new Timeline();
    const setRadio = (z: number) => radio.position.set(RADIO_X, 0, z);
    setRadio(0);
    geometry();

    function endState(o: HydraulikaOutcome): void {
      dy1 = 0;
      lift = o.result === "sila" ? 0 : o.lift;
      setRadio(o.result === "ok" ? RADIO_Z_END : 0);
      geometry();
    }

    return {
      scene,
      camera: { position: [0.3, 1.3, 5.1], target: [0.3, 0.4, 0.3], fov: 45, minDistance: 2, maxDistance: 10 },
      controls,
      info: () =>
        `Hmotnost plechu a trosek na vysílačce: <b>${f0(v.m)} kg</b>, g = ${f0(v.g)} N/kg<br>` +
        `Největší síla, kterou tým zvládne na malém pístu: <b>${f0(v.maxSila)} N</b><br>` +
        `Jedno pumpnutí posune malý píst o <b>${f2(v.h1)} m</b>, tým vydrží nejvýš <b>${f0(v.pumpnuti)} pumpnutí</b><br>` +
        `Aby šla vysílačka vytáhnout, musí se plech zvednout aspoň o <b>${f0(v.potrebnyZdvih * 100)} cm</b>`,
      setParams(np) {
        p = np;
        slS1.set(p.S1);
        slS2.set(p.S2);
        if (!tl.running) geometry();
      },
      setLocked(locked) {
        slS1.setDisabled(locked);
        slS2.setDisabled(locked);
      },
      play(o, pp) {
        p = pp;
        dy1 = 0;
        lift = 0;
        setRadio(0);
        geometry();
        if (o.result === "sila")
          return tl.run([
            {
              dur: HYDRAULIKA.SHAKE_S,
              tick: (_s, t) => {
                dy1 = 0.01 * Math.abs(Math.sin(30 * t)) * Math.max(0, 1 - t / HYDRAULIKA.SHAKE_S);
                geometry();
              },
            },
            { dur: 0, tick: () => endState(o) },
          ]);
        const per = hydraulikaPerStroke(v, pp);
        const steps: Step[] = [];
        for (let k = 0; k < o.n; k++)
          steps.push({
            dur: HYDRAULIKA.STROKE_S,
            tick: (s) => {
              lift = (k + Math.min(1, 2 * s)) * per;
              dy1 = s >= 1 ? 0 : STROKE * Math.sin(Math.PI * s);
              geometry();
              ctx.live(`Pumpujeme… ${k + 1}. pumpnutí, plech je nahoře o ${f1(lift * 100)} cm`, "work");
            },
          });
        steps.push({ dur: 0, tick: () => ((lift = o.lift), (dy1 = 0), geometry()) });
        if (o.result === "zdvih")
          steps.push({
            dur: HYDRAULIKA.WIGGLE_S,
            tick: (s, t) => setRadio(s >= 1 ? 0 : 0.04 * Math.abs(Math.sin(12 * t))),
          });
        else steps.push({ dur: HYDRAULIKA.SLIDE_S, tick: (s) => setRadio(RADIO_Z_END * smoothstep(s)) });
        steps.push({ dur: 0, tick: () => endState(o) });
        return tl.run(steps);
      },
      showEnd(o, pp) {
        tl.cancel();
        p = pp;
        endState(o);
      },
      reset() {
        tl.cancel();
        dy1 = 0;
        lift = 0;
        setRadio(0);
        geometry();
      },
      update(dt, time) {
        tl.update(dt);
        sea.update(time);
      },
      graph(gp) {
        const Fz = hydraulikaF2(v) / 1000;
        const Fm = v.maxSila / 1000;
        const rm = hydraulikaPomerMax(v);
        const r = hydraulikaPomer(gp);
        return {
          title: "<b>Čím větší je velký píst oproti malému, tím menší sílu potřebujete</b>",
          xtitle: "poměr ploch S<sub>2</sub> : S<sub>1</sub> (kolikrát je velký píst větší)",
          ytitle: "potřebná síla F<sub>1</sub> [kN] (1 kN = 1000 N)",
          xmin: 0,
          xmax: HYDRAULIKA.R_MAX,
          ymin: 0,
          series: [
            { kind: "line", color: GC.blue, width: 3, label: "síla potřebná na malém pístu", points: sample((x) => Fz / x, HYDRAULIKA.R_MIN, HYDRAULIKA.R_MAX, 0.5) },
            { kind: "line", color: GC.green, label: "největší síla vašeho týmu", points: [[0, Fm], [HYDRAULIKA.R_MAX, Fm]] },
            { kind: "line", color: GC.purple, label: "hranice zdvihu (víc už nevypumpujete)", points: [[rm, 0], [rm, Fz / HYDRAULIKA.R_MIN]] },
            { kind: "dots", color: GC.orange, radius: 7, label: "vaše nastavení", points: [[r, Fz / r]] },
          ],
        };
      },
      dispose() {
        tl.cancel();
      },
    };
  },
};
