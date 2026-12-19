// Stanoviště 3 – Doprava vody na vyvýšeninu – nakloněná rovina: scene, controls, graph and notes
// (rules: shared/stations/barely.ts). The rock edge is at x = 0, the rock extends to +x, the beach and the sea to −x.
// The barrel moves along the path coordinate s: s < 0 sand, 0..L ramp, s > L rock top.
import { Color, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, PlaneGeometry, Vector3, type ColorRepresentation } from "three";
import { f0, f2 } from "../../shared/format";
import {
  barely,
  BARELY,
  barelyForce,
  barelyWeight,
  rampRun,
  seaEdge,
  type BarelyOutcome,
  type BarelyParams,
  type BarelyVariant,
} from "../../shared/stations/barely";
import { Arrow, PAL, at, barrel, box, bush, label, pebbles, person, rock } from "../render/kit";
import { BEACH_BERM, SITE_SHAPES } from "../render/world";
import { slider } from "../ui/controls";
import { h } from "../ui/dom";
import { nu, q, taskHtml } from "../ui/task";
import { GC, sample } from "../ui/graph";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const R = 0.3; // barrel radius
const SK = 0.0012; // weight arrow scale (m per N)
const F_ARROW = 0.55; // length of the pushing-force arrow (m)
const S_START = -0.6; // barrel start on the sand, before the ramp foot
const SHORE = -7.5; // island shoreline under the site; the global sea and the sea floor start here
const DEPTH = 16; // z extent of the surf zone
/** Where the barrel path runs on the −x side: the beach (0), beyond the shoreline the world sea surface (−BEACH_BERM;
 *  the sea floor itself lies deeper), so a barrel left past the shoreline stands in the surf instead of on the bottom. */
const ground = (x: number) => Math.max(SITE_SHAPES.barely.local!(x, 0), -BEACH_BERM);
const SEAM_K = 3; // wing-sheet seams at k·1.5 m from the ramp centre, |k| ≤ 3
const FADE = 3; // the surf strips fade out over the last 3 m at both z ends, where the site blends into the island

/** Flat strip 1 m wide (x) × DEPTH (z) at y = 0, opacity `opacity` fading to 0 towards both z ends; scale x to size. */
function surfStrip(color: ColorRepresentation, opacity: number): Mesh {
  const g = new PlaneGeometry(1, DEPTH, 1, 16);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position");
  const c = new Color(color);
  const rgba = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const a = Math.min(1, (DEPTH / 2 - Math.abs(pos.getZ(i))) / FADE);
    rgba.set([c.r, c.g, c.b, a * opacity], i * 4);
  }
  g.setAttribute("color", new Float32BufferAttribute(rgba, 4));
  const m = new Mesh(g, new MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, flatShading: true }));
  m.receiveShadow = true;
  return m;
}

export const barelyClient: StationClient<BarelyVariant, BarelyParams, BarelyOutcome> = {
  def: barely,
  actionLabel: "Tlačit barel",
  idleStatus: "Nastavte délku rampy a zkuste barel dotlačit na skálu.",
  runningStatus: (o) => (o.result === "voda" ? "Pokládáte rampu…" : "Tlačíme barel nahoru…"),
  graphText: `<h4>Jak číst graf</h4>
<ul>
<li><b style="color:${GC.blue}">Modrá křivka</b> – jakou silou musíte barel tlačit při dané délce rampy <i>l</i>.</li>
<li><b style="color:${GC.green}">Zelená čára</b> – největší síla vašeho týmu. Nad ní barel neutlačíte.</li>
<li><b style="color:${GC.purple}">Fialová čára</b> – nejdelší rampa, která se vejde na pláž. Vpravo od ní by konec rampy byl v moři.</li>
<li><b style="color:${GC.orange}">Oranžový bod</b> – vaše rampa.</li>
</ul>
<p>Potřebná síla a délka rampy jsou <b>nepřímo úměrné</b>: když rampu prodloužíme 2×, síla se 2× zmenší – křivka je hyperbola.
Barel dostanete nahoru, když je bod <b>pod zelenou čarou</b> a zároveň <b>vlevo od fialové</b>.</p>`,
  theory: `<h3>Zápis do sešitu: Nakloněná rovina</h3>
<h4>1. Co je nakloněná rovina</h4>
<p>Nakloněná rovina je rovná plocha skloněná vůči vodorovné rovině – rampa, cesta do kopce, schody, klín, šroub.<br>
<i>l</i> … délka nakloněné roviny &nbsp; <i>h</i> … výška, do které těleso dostaneme</p>
<h4>2. Síla potřebná k tlačení tělesa nahoru</h4>
<p>Zvednout těleso svisle nahoru vyžaduje sílu stejně velkou jako tíhová síla <i>F</i><sub>g</sub> = <i>m</i> · <i>g</i>. Po nakloněné rovině stačí síla menší:</p>
<p class="formula"><b><i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i></b></p>
<p>→ Čím <b>delší</b> rampa do stejné výšky, tím <b>menší</b> síla stačí.<br>
→ Síla a délka rampy jsou <b>nepřímo úměrné</b>: když <i>l</i> zvětšíme 2×, potřebná síla se 2× zmenší.</p>
<h4>3. Zlaté pravidlo mechaniky</h4>
<p>Co ušetříme na síle, musíme přidat na dráze: <b><i>F</i> · <i>l</i> = <i>F</i><sub>g</sub> · <i>h</i></b>.<br>
Po dlouhé rampě tlačíme menší silou, ale musíme ujít delší cestu.</p>
<h4>4. Kde se nakloněná rovina používá</h4>
<p>Nájezdové rampy pro vozíky a auta, serpentiny na horských silnicích, schody, klín, sekera, šroub – závit šroubu je nakloněná rovina navinutá kolem válce.</p>
<h4>5. Řešený příklad</h4>
<p>Barel <i>m</i> = 100&nbsp;kg → <i>F</i><sub>g</sub> = <i>m</i> · <i>g</i> = 100&nbsp;kg · 10&nbsp;N/kg = 1&nbsp;000&nbsp;N. Musíme ho dostat do výšky <i>h</i> = 1&nbsp;m. Tým zvládne tlačit silou 250&nbsp;N.<br>
Potřebujeme: <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i> ≤ 250&nbsp;N → <i>l</i> ≥ 1&nbsp;000&nbsp;N · 1&nbsp;m : 250&nbsp;N = <b>4&nbsp;m</b>.<br>
Na rampě dlouhé 5&nbsp;m je potřeba síla <i>F</i> = 1&nbsp;000&nbsp;N · 1&nbsp;m : 5&nbsp;m = <b>200&nbsp;N</b> – to tým zvládne.</p>`,

  create(ctx) {
    const v = ctx.variant;
    const H = v.h;
    let p: BarelyParams = barely.defaultParams(v);
    let flooding = false;
    const scene = ctx.root;

    // Surf zone on the beach (the island's sea starts at the shoreline x = −7,5): wet sand, then a thin water sheet
    // from the shoreline up to the sea's edge x_more with a foam line, so a ramp longer than lmax ends in the surf.
    const xMore = seaEdge(v);
    const wetW = xMore + 0.9 - SHORE;
    const wet = surfStrip(0xc9ad74, 0.9);
    wet.scale.x = wetW;
    wet.position.set(SHORE + wetW / 2, 0.008, 0);
    const sea = surfStrip(PAL.sea, 0.72);
    sea.position.y = 0.025;
    const foam = surfStrip(PAL.white, 0.8);
    foam.scale.x = 0.25;
    foam.position.y = 0.035;
    wet.renderOrder = 1;
    sea.renderOrder = 2;
    foam.renderOrder = 3;
    scene.add(wet, sea, foam);
    const setSea = (xe: number) => {
      sea.scale.x = Math.max(0.01, xe - SHORE);
      sea.position.x = (xe + SHORE) / 2;
      foam.position.x = xe;
    };

    scene.add(pebbles(17, 40, -5, 5, -4, 3, (x, z) => Math.abs(z) < 1 || (x > -0.2 && Math.abs(z) < 1.8)));

    // The rock – the safe place above the tide.
    const cliff = box(5, H, 3.2, PAL.rock);
    cliff.position.set(2.5, H / 2, 0);
    const grass = box(5, 0.04, 3.2, PAL.grass);
    grass.position.set(2.5, H + 0.02, 0);
    scene.add(cliff, grass);
    scene.add(at(rock(0.45, 0.35, 0.4, 31, PAL.rockDark), 0.15, 0, -1.55));
    scene.add(at(rock(0.35, 0.25, 0.35, 32), 0.1, 0, 1.6));
    scene.add(at(rock(0.6, 0.45, 0.5, 33, PAL.rockDark), 5.0, 0, 1.2));
    scene.add(at(bush(0.6, 41), 4.0, H + 0.04, -1.0));
    scene.add(at(bush(0.45, 42), 4.4, H + 0.04, 0.9));
    const safe = label("bezpečné místo nad přílivem", { size: 0.3 });
    safe.position.set(3.3, H + 1.2, 0);
    scene.add(safe);

    // More barrels threatened by the tide (decoration).
    for (let i = 0; i < 2; i++) scene.add(at(barrel(0.28, 0.85, 0x2659bf, true), -0.6 - 0.7 * i, 0.425, -1.9));

    // Ramp of wing sheets: a plate along local x with seams and riveted edges.
    const ramp = new Group();
    const plate = box(1, 0.06, 1.5, 0xb8bdc7);
    const edges = [-0.7, 0.7].map((z) => at(box(1, 0.066, 0.05, PAL.metalDark), 0, 0, z));
    const seams: { k: number; m: Mesh }[] = [];
    for (let k = -SEAM_K; k <= SEAM_K; k++) {
      const m = at(box(0.04, 0.068, 1.5, PAL.metalDark), k * 1.5, 0, 0);
      seams.push({ k, m });
    }
    ramp.add(plate, ...edges, ...seams.map((s) => s.m));
    scene.add(ramp);

    // Barrel of drinking water and the two castaways pushing it.
    const barrelG = new Group();
    barrelG.add(barrel(R, 0.9, 0x2659bf));
    scene.add(barrelG);
    const people = [person({ shirt: 0xe65a33, reach: true, height: 1.3 }), person({ shirt: 0x3373d9, reach: true, height: 1.3 })];
    scene.add(...people);

    // Force arrows.
    const arrG = new Arrow(0xd91a1a, 0.035);
    const arrF = new Arrow(0x1ab31a, 0.035);
    const labG = label("*F*_{g}", { size: 0.32, color: "#b30000" });
    const labF = label("*F*", { size: 0.32, color: "#008000" });
    scene.add(arrG, arrF, labG, labF);
    // shown by the scene after solving instead (ui/station-scene.ts): hidden meanwhile (with the team pushing it and its arrows)
    for (const o of [barrelG, ...people, arrG, arrF, labG, labF]) o.userData.storyItem = true;

    const tl = new Timeline();

    // ----- geometry -----
    const run = () => rampRun(v, p.L);
    /** Point on the barrel's path at height `off` above the surface. */
    function pathPoint(s: number, off: number): Vector3 {
      const c = run();
      if (s < 0) return new Vector3(-c + s, ground(-c + s) + off, 0);
      if (s > p.L) return new Vector3(s - p.L, H + off, 0);
      return new Vector3(-c + (s * c - off * H) / p.L, (s * H + off * c) / p.L, 0);
    }

    function placeRamp(shift = 0): void {
      const c = run();
      ramp.rotation.z = Math.atan2(H, c);
      ramp.position.set(-c / 2 + shift - (H / p.L) * 0.03, H / 2 + (c / p.L) * 0.03, 0);
      plate.scale.x = p.L;
      for (const e of edges) e.scale.x = p.L;
      for (const { k, m } of seams) m.visible = Math.abs(k * 1.5) < p.L / 2 - 0.2;
    }

    function placeBarrel(s: number, forceVisible: boolean): void {
      const mid = pathPoint(s, R + 0.03);
      barrelG.position.copy(mid);
      barrelG.rotation.z = -s / R;
      const lean = 0.35;
      people.forEach((pp, i) => {
        pp.position.copy(pathPoint(s - 0.75, 0)).setZ(i ? 0.35 : -0.35);
        pp.rotation.z = -lean;
      });
      const fg = barelyWeight(v) * SK;
      arrG.set(mid.clone().add(new Vector3(0, R + fg, 0.6)), new Vector3(0, -fg, 0));
      labG.position.copy(mid).add(new Vector3(0.3, R + fg * 0.6, 0.6));
      const c = run();
      const u = s > p.L ? new Vector3(1, 0, 0) : new Vector3(c / p.L, H / p.L, 0);
      // Fixed length: the arrow only shows the direction of the push, it must not give the needed force away.
      const fl = F_ARROW;
      const start = mid.clone().addScaledVector(u, -(R + 0.05 + fl));
      arrF.set(start.clone().add(new Vector3(0, 0, 0.6)), u.clone().multiplyScalar(fl));
      labF.position.copy(start).add(new Vector3(0, 0.35, 0.6));
      arrF.visible = forceVisible;
      labF.visible = forceVisible;
    }

    function idle(): void {
      flooding = false;
      placeRamp();
      placeBarrel(S_START, true);
    }

    // ----- controls -----
    const slL = slider({
      label: "Délka rampy z plechů křídla",
      min: BARELY.L_MIN,
      max: BARELY.L_MAX,
      step: BARELY.L_STEP,
      value: p.L,
      format: (L) => `délka rampy &nbsp; <i>l</i> = <b>${f2(L)}&nbsp;m</b>`,
      onInput: (L) => ctx.setParams({ L }),
    });
    const controls = h("div", { class: "ctl-group" }, slL.el);

    idle();
    setSea(xMore);

    return {
      camera: { position: [-3.3, 3.0, 14.6], target: [-3.1, 1.2, 0], fov: 45, minDistance: 5, maxDistance: 22 },
      controls,
      info: () =>
        taskHtml({
          story: "Stoupá příliv a barel s pitnou vodou je potřeba dostat na skálu. Zvednout ho přímo nahoru tým nezvládne, proto si z plechů křídla postaví rampu.",
          given: [
            ...(v.voda
              ? [
                  { label: "prázdný barel", value: q("m", f0(v.m - v.voda), "kg", "0") },
                  { label: "voda v barelu", value: q("V", f0(v.voda), "l") },
                  { label: "hustota vody", value: q("ρ", "1000", "kg/m³") },
                ]
              : [{ label: "hmotnost barelu s vodou", value: q("m", f0(v.m), "kg") }]),
            { label: "tíhové zrychlení", value: q("g", "10", "N/kg") },
            { label: "výška skály", value: q("h", f2(H), "m") },
            { label: "největší síla týmu", value: q("F", f0(v.fmax), "N", "max") },
            { label: "nejdelší rampa, která se vejde na pláž", value: q("l", f2(v.lmax), "m", "max") },
          ],
          goal: `Zvolte délku rampy tak, aby tým barel dotlačil na skálu. Rampa delší než ${nu(f2(v.lmax), "m")} by skončila v příboji.`,
        }),
      setParams(np) {
        p = np;
        slL.set(p.L);
        if (!tl.running) idle();
      },
      setLocked(locked) {
        slL.setDisabled(locked);
      },
      play(o) {
        idle();
        if (o.result === "ok") {
          const end = p.L + 0.9;
          return tl.run([{ dur: 4, tick: (k) => placeBarrel(S_START + (end - S_START) * k, k < 1) }]);
        }
        if (o.result === "sila") {
          const top = 0.3 * p.L;
          return tl.run([
            {
              dur: 3.2,
              tick: (_k, t) => {
                let s: number;
                if (t < 1.5) s = S_START + ((top - S_START) * t) / 1.5;
                else if (t < 2.2) s = top + 0.04 * Math.sin(40 * t);
                else if (t < 3.2) s = top - (top - S_START) * (t - 2.2);
                else s = S_START;
                placeBarrel(s, true);
              },
            },
          ]);
        }
        // Ramp too long: its foot lies in the surf, the waves flood up past it and wash it about. The legacy surge went to
        // foot + 1,2 m, which for very long ramps lies seawards of the edge; the surge always runs at least 0,6 m inland.
        flooding = true;
        const target = Math.max(-run() + 1.2, xMore + 0.6);
        return tl.run([
          {
            dur: 3,
            tick: (_k, t) => {
              const k = Math.min(1, t / 1.2);
              setSea(xMore + (target - xMore) * k + 0.25 * Math.sin(6 * t));
              placeRamp(0.12 * Math.sin(9 * t) * k);
            },
          },
          { dur: 0, tick: idle },
        ]);
      },
      showEnd(o) {
        tl.cancel();
        idle();
        if (o.result === "ok") placeBarrel(p.L + 0.9, false);
      },
      reset() {
        tl.cancel();
        idle();
      },
      update(dt, time) {
        tl.update(dt);
        if (!flooding) setSea(xMore + 0.12 * Math.sin(1.5 * time));
      },
      graph(gp) {
        const Fg = barelyWeight(v);
        return {
          title: "<b>Čím delší rampa, tím menší síla stačí</b>",
          xtitle: "délka rampy &nbsp; <i>l</i>/m",
          ytitle: "potřebná síla &nbsp; <i>F</i>/N",
          xmin: 0,
          xmax: BARELY.L_MAX,
          ymin: 0,
          series: [
            { kind: "line", color: GC.blue, width: 3, label: "potřebná síla <i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i>", points: sample((x) => barelyForce(v, x), H, BARELY.L_MAX, 0.1) },
            { kind: "line", color: GC.green, label: "největší síla vašeho týmu", points: [[0, v.fmax], [BARELY.L_MAX, v.fmax]] },
            { kind: "line", color: GC.purple, label: "nejdelší rampa, která se vejde na pláž", points: [[v.lmax, 0], [v.lmax, Fg]] },
            { kind: "dots", color: GC.orange, radius: 7, label: "vaše rampa", points: [[gp.L, barelyForce(v, gp.L)]] },
          ],
        };
      },
      dispose() {
        tl.cancel();
      },
    };
  },
};
