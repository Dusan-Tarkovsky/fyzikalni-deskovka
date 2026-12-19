// Stanoviště 2 – Hydraulický zvedák: scene, controls, graph and notes (rules: shared/stations/hydraulika.ts).
// The radio is wedged under a riveted fuselage sheet that rests on the big piston (S2) and a stone; the team pushes
// the small piston (S1) on the left down in one long press. Both cylinders are drawn with radius 2·√(S/π)
// (2× enlarged).
import { Group, Mesh, Vector3 } from "three";
import { f0, f1, f2, smoothstep } from "../../shared/format";
import {
  hydraulika,
  HYDRAULIKA,
  hydraulikaF2,
  hydraulikaPomer,
  hydraulikaPomerMax,
  type HydraulikaOutcome,
  type HydraulikaParams,
  type HydraulikaVariant,
} from "../../shared/stations/hydraulika";
import { Arrow, PAL, at, box, cyl, label, mat, pebbles, rock, rod } from "../render/kit";
import { slider } from "../ui/controls";
import { h } from "../ui/dom";
import { gText, nu, q, taskHtml } from "../ui/task";
import { GC, sample } from "../ui/graph";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const X1 = -1.6; // small cylinder
const Y1_TOP = 0.95; // small piston at rest
const SHELL1_H = 0.97;
const TRAVEL = 0.75; // visual small-piston travel for the full press (piston bottom at Y1_TOP − TRAVEL)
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
  actionLabel: "Zmáčknout",
  idleStatus: "Nastavte plochy obou pístů a stiskněte Zmáčknout – tým zatlačí malý píst jedním dlouhým stiskem.",
  runningStatus: (o) => (o.result === "sila" ? "Tým se opírá do pístu ze všech sil…" : "Tlačíme…"),
  graphText: `<h4>Jak číst graf</h4>
<ul>
<li><b style="color:${GC.blue}">Modrá křivka</b> – jakou sílu musíte vyvinout na malý píst při daném poměru ploch <i>S</i><sub>2</sub> : <i>S</i><sub>1</sub>.</li>
<li><b style="color:${GC.green}">Zelená čára</b> – největší síla vašeho týmu. Vlevo od průsečíku je síla příliš velká.</li>
<li><b style="color:${GC.purple}">Fialová čára</b> – největší poměr, při kterém plech ještě zvednete o potřebný kus, když malý píst zatlačíte až na doraz. Vpravo od ní je zdvih příliš malý.</li>
<li><b style="color:${GC.orange}">Oranžový bod</b> – vaše nastavení.</li>
</ul>
<p>Potřebná síla a poměr ploch jsou <b>nepřímo úměrné</b>: když poměr <i>S</i><sub>2</sub> : <i>S</i><sub>1</sub> zvětšíme 2×, potřebná síla se 2× zmenší.
Tým uspěje, když je bod <b>pod zelenou čarou</b> a zároveň <b>vlevo od fialové</b>.</p>`,
  theory: `<h3>Zápis do sešitu: Hydraulické zařízení</h3>
<h4>1. Tlak</h4>
<p>Tlak vyjadřuje, jak velká síla působí na jednotku plochy.<br>
<span class="formula"><i>p</i> = <i>F</i> : <i>S</i></span>, &nbsp; jednotkou je pascal: 1&nbsp;Pa = 1&nbsp;N/m<sup>2</sup><br>
Čím menší plocha, tím větší tlak při stejné síle (jehla, nůž).</p>
<h4>2. Pascalův zákon</h4>
<p><i>Tlak vyvolaný vnější silou na kapalinu v uzavřené nádobě je ve všech místech kapaliny stejný.</i><br>
Kapalina je téměř nestlačitelná – tlak „přenese“ do všech míst.</p>
<h4>3. Hydraulický lis (zvedák, brzdy)</h4>
<p>Dva válce s písty propojené kapalinou: <b>malý píst</b> (plocha <i>S</i><sub>1</sub>, síla <i>F</i><sub>1</sub>) a <b>velký píst</b> (plocha <i>S</i><sub>2</sub>, síla <i>F</i><sub>2</sub>).<br>
Tlak pod oběma písty je stejný:</p>
<p class="formula"><i>F</i><sub>1</sub> : <i>S</i><sub>1</sub> = <i>F</i><sub>2</sub> : <i>S</i><sub>2</sub></p>
<p>Potřebná síla na malém pístu: <span class="formula"><i>F</i><sub>1</sub> = <i>F</i><sub>2</sub> · <i>S</i><sub>1</sub> : <i>S</i><sub>2</sub></span><br>
→ Kolikrát je velký píst větší než malý, <b>tolikrát menší</b> sílu potřebujeme.<br>
Plochy stačí dosadit ve stejných jednotkách (např. obě v cm<sup>2</sup>) – záleží jen na jejich poměru.</p>
<h4>4. Tíhová síla</h4>
<p class="formula"><i>F</i><sub>g</sub> = <i>m</i> · <i>g</i>, &nbsp;&nbsp; <i>g</i> = 10&nbsp;N/kg</p>
<h4>5. Zlaté pravidlo mechaniky</h4>
<p><i>Co ušetříme na síle, ztratíme na dráze.</i><br>
Kapalina, kterou vytlačí malý píst, se přelije pod velký píst (objem <i>V</i> = <i>S</i> · <i>h</i> je stejný):<br>
<span class="formula"><i>S</i><sub>1</sub> · <i>h</i><sub>1</sub> = <i>S</i><sub>2</sub> · <i>h</i><sub>2</sub></span> &nbsp; → &nbsp; <b><i>h</i><sub>2</sub> = <i>h</i><sub>1</sub> · <i>S</i><sub>1</sub> : <i>S</i><sub>2</sub></b><br>
Malý píst musíme zatlačit o velký kus, aby se velký píst zvedl jen o malý kousek.<br>
Velký poměr ploch = malá síla, ale malý zdvih. Musíme najít <b>rozumný kompromis</b>.</p>
<h4>6. Řešený příklad</h4>
<p>Auto <i>m</i> = 900&nbsp;kg, <i>S</i><sub>1</sub> = 5&nbsp;cm<sup>2</sup>, <i>S</i><sub>2</sub> = 150&nbsp;cm<sup>2</sup>, malý píst zatlačíme o <i>h</i><sub>1</sub> = 1,5&nbsp;m.<br>
<i>F</i><sub>2</sub> = 900&nbsp;kg · 10&nbsp;N/kg = 9&nbsp;000&nbsp;N<br>
<i>F</i><sub>1</sub> = 9&nbsp;000&nbsp;N · 5&nbsp;cm<sup>2</sup> : 150&nbsp;cm<sup>2</sup> = <b>300&nbsp;N</b><br>
<i>h</i><sub>2</sub> = 1,5&nbsp;m · 5&nbsp;cm<sup>2</sup> : 150&nbsp;cm<sup>2</sup> = 0,05&nbsp;m = <b>5&nbsp;cm</b> → auto se zvedne o 5&nbsp;cm.<br>
<i>Skutečný zvedák má krátký malý válec a pumpuje se: každé pumpnutí dotlačí kousek kapaliny. Dlouhý stisk je totéž, jako kdybychom sečetli všechna pumpnutí.</i></p>
<h4>7. Kde se hydraulika používá</h4>
<p>Hydraulický zvedák v autoservisu, brzdy auta, bagr, lis, zvedací plošina, kadeřnické křeslo.</p>`,

  create(ctx) {
    const v = ctx.variant;
    let p: HydraulikaParams = hydraulika.defaultParams(v);
    let dy1 = 0; // small-piston push-down
    let lift = 0; // big-piston (sheet) lift [m]
    const scene = ctx.root;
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
    radio.userData.storyItem = true; // shown by the scene after solving instead (ui/station-scene.ts): hidden meanwhile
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
    const arrowLabel = label("*F*_{1}", { size: 0.16, color: "#c05a00" });
    scene.add(arrowLabel);

    // ----- pipe (translucent, the fluid core shows the connection) -----
    scene.add(rod(new Vector3(X1, PIPE_Y, 0), new Vector3(X2, PIPE_Y, 0), 0.035, mat(0x737373, { opacity: 0.45 }), 8));
    scene.add(rod(new Vector3(X1, PIPE_Y, 0), new Vector3(X2, PIPE_Y, 0), 0.02, 0x3373f2, 6));

    const l1 = label("malý píst *S*_{1}", { size: 0.12 });
    l1.position.set(X1, 0.1, 0.45);
    const l2 = label("velký píst *S*_{2}", { size: 0.12 });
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
      label: "Plocha malého pístu (tlačí tým)",
      min: HYDRAULIKA.S1_MIN,
      max: HYDRAULIKA.S1_MAX,
      step: HYDRAULIKA.S1_STEP,
      value: p.S1,
      format: (s) => `<i>S</i><sub>1</sub> = <b>${f0(s)}&nbsp;cm²</b>`,
      onInput: (S1) => ctx.setParams({ ...p, S1 }),
    });
    const slS2 = slider({
      label: "Plocha velkého pístu (pod plechem)",
      min: HYDRAULIKA.S2_MIN,
      max: HYDRAULIKA.S2_MAX,
      step: HYDRAULIKA.S2_STEP,
      value: p.S2,
      format: (s) => `<i>S</i><sub>2</sub> = <b>${f0(s)}&nbsp;cm²</b>`,
      onInput: (S2) => ctx.setParams({ ...p, S2 }),
    });
    const controls = h("div", { class: "ctl-group" }, slS1.el, slS2.el);

    const tl = new Timeline();
    const setRadio = (z: number) => radio.position.set(RADIO_X, 0, z);
    setRadio(0);
    geometry();

    function endState(o: HydraulikaOutcome): void {
      // The piston stays pushed in, showing how far the team got.
      // Attempts saved before the press replaced pumping have no `stisk`.
      dy1 = (o.stisk ?? 0) * TRAVEL;
      lift = o.result === "sila" ? 0 : o.lift;
      setRadio(o.result === "ok" ? RADIO_Z_END : 0);
      geometry();
    }

    return {
      camera: { position: [0.3, 1.3, 5.1], target: [0.3, 0.4, 0.3], fov: 45, minDistance: 2, maxDistance: 10 },
      controls,
      info: () =>
        taskHtml({
          story: "Vysílačka je zaklíněná pod těžkým plechem z trupu. Pod plechem stojí velký píst hydraulického zvedáku, tým tlačí na malý píst.",
          given: [
            { label: "hmotnost plechu a trosek", value: v.hard ? q("m", f2(v.m / 1000), "t") : q("m", f0(v.m), "kg") },
            { label: "tíhové zrychlení", value: q("g", gText(v.g), "N/kg") },
            { label: "největší síla týmu na malém pístu", value: q("F", f0(v.maxSila), "N", "max") },
            { label: "o kolik tým nejvýš zatlačí malý píst", value: v.hard ? q("h", f0(v.s1 * 100), "cm", "1") : q("h", f2(v.s1), "m", "1") },
          ],
          goal: `Zvedněte plech aspoň o <b>${nu(v.hard ? f1(v.potrebnyZdvih * 100) : f0(v.potrebnyZdvih * 100), "cm")}</b>, aby šla vysílačka vytáhnout.`,
          hint: "Tým zatlačí malý píst jedním dlouhým stiskem – nejvýš až na doraz.",
        }),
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
        // One long, steady press: the piston goes down at a constant speed, the sheet rises in proportion.
        let lastLive = "";
        const press = {
          dur: o.stisk * HYDRAULIKA.PRESS_S,
          tick: (s: number) => {
            const k = o.stisk * s; // part of the full travel pushed so far
            dy1 = k * TRAVEL;
            lift = o.lift * s;
            geometry();
            const pct = Math.round(100 * k);
            const bar =
              `<span style="display:inline-block;width:90px;height:10px;border:1px solid currentColor;border-radius:3px;vertical-align:middle;overflow:hidden">` +
              `<span style="display:block;height:100%;width:${pct}%;background:currentColor"></span></span>`;
            const msg =
              `Tlačíme… ${bar} ${pct}&nbsp;%<br>` +
              `píst zatlačen o <b>${f2(k * v.s1)}&nbsp;m</b>, plech je nahoře o <b>${f1(lift * 100)}&nbsp;cm</b>`;
            if (msg !== lastLive) ctx.live(msg, "work");
            lastLive = msg;
          },
        };
        const after =
          o.result === "zdvih"
            ? { dur: HYDRAULIKA.WIGGLE_S, tick: (s: number, t: number) => setRadio(s >= 1 ? 0 : 0.04 * Math.abs(Math.sin(12 * t))) }
            : { dur: HYDRAULIKA.SLIDE_S, tick: (s: number) => setRadio(RADIO_Z_END * smoothstep(s)) };
        return tl.run([press, after, { dur: 0, tick: () => endState(o) }]);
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
      update(dt) {
        tl.update(dt);
      },
      graph(gp) {
        const Fz = hydraulikaF2(v) / 1000;
        const Fm = v.maxSila / 1000;
        const rm = hydraulikaPomerMax(v);
        const r = hydraulikaPomer(gp);
        return {
          title: "<b>Čím větší je velký píst oproti malému, tím menší sílu potřebujete</b>",
          xtitle: "poměr ploch <i>S</i><sub>2</sub> : <i>S</i><sub>1</sub> (kolikrát je velký píst větší)",
          ytitle: "potřebná síla &nbsp; <i>F</i><sub>1</sub>/kN &nbsp; (1&nbsp;kN = 1&nbsp;000&nbsp;N)",
          xmin: 0,
          xmax: HYDRAULIKA.R_MAX,
          ymin: 0,
          series: [
            { kind: "line", color: GC.blue, width: 3, label: "síla potřebná na malém pístu", points: sample((x) => Fz / x, HYDRAULIKA.R_MIN, HYDRAULIKA.R_MAX, 0.5) },
            { kind: "line", color: GC.green, label: "největší síla vašeho týmu", points: [[0, Fm], [HYDRAULIKA.R_MAX, Fm]] },
            { kind: "line", color: GC.purple, label: "hranice zdvihu (dál už píst nezatlačíte)", points: [[rm, 0], [rm, Fz / HYDRAULIKA.R_MIN]] },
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
