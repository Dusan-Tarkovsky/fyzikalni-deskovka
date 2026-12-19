// Stanoviště 3 – Stavba přístřešku (podpůrná varianta): scene, controls, graph and notes
// (rules: shared/stations/pristresek.ts). Layout of the legacy scene: mat with supplies at the origin, four posts at
// x = ±d/2, z = ±1, the roof sheet's low edge at x = −c/2, y = 1 and its high edge at x = +c/2, y = 1 + h.
import { Group, Vector3 } from "three";
import { clamp, f2 } from "../../shared/format";
import {
  PRISTRESEK,
  VYZTUHY,
  pristresek,
  pristresekCover,
  pristresekForce,
  pristresekHMax,
  type PristresekOutcome,
  type PristresekParams,
  type PristresekVariant,
} from "../../shared/stations/pristresek";
import { Arrow, PAL, alignBetween, at, ball, box, label, mat, ownMat, pebbles, rng, rod } from "../render/kit";
import { choice, slider } from "../ui/controls";
import { h } from "../ui/dom";
import { q, taskHtml } from "../ui/task";
import { GC } from "../ui/graph";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const Y0 = PRISTRESEK.Y0;
const ZW = 1.0; // half-depth of the shelter (posts at z = ±ZW)
const ROOF_DEPTH = 2 * ZW + 0.3;
const SHEAR_MAX = 0.9;
const DT = 1 / 60; // the legacy rain ran at a fixed 60 Hz step
const N_DROPS = 90;
const RAIN_SPAWN_S = 3.5;
const WET_COUNT = 10;

const CRATE_C = 0x996633; // (0.6, 0.4, 0.2)
const CRATE_WET = 0x664526; // (0.4, 0.27, 0.15)
const POST_C = 0x8c6b40; // (0.55, 0.42, 0.25)
const BRACE_C = 0x99784a; // (0.6, 0.47, 0.28)
const DROP_C = 0x4d8cff; // (0.3, 0.55, 1)

/** Drop states of the legacy: falling, running down the roof, sitting on the roof, dripping off the edge, leaking. */
const enum K {
  Fall,
  Run,
  Sit,
  Drip,
  Leak,
}

export const pristresekClient: StationClient<PristresekVariant, PristresekParams, PristresekOutcome> = {
  def: pristresek,
  actionLabel: "Test počasí",
  idleStatus: "Nastavte převýšení střechy, vyberte výztuhu a spusťte test počasí.",
  runningStatus: () => "Přichází vítr…",
  graphText: `<h4>Jak číst graf</h4>
<ul>
<li><b style="color:${GC.blue}">Modrá přímka</b> – jak velká síla táhne 1&nbsp;kg vody dolů po vaší střeše při daném převýšení <i>h</i>.</li>
<li><b style="color:${GC.green}">Zelená čára</b> – síla potřebná, aby voda opravdu stekla (listy ji drží). Pod ní voda zůstává na střeše a zatéká.</li>
<li><b style="color:${GC.purple}">Fialová čára</b> – největší převýšení, kdy plachta ještě zakryje celý chráněný prostor. Vpravo od ní je střecha moc krátká.</li>
<li><b style="color:${GC.orange}">Oranžový bod</b> – vaše střecha.</li>
</ul>
<p>Síla a převýšení jsou <b>přímo úměrné</b>: graf je přímka z počátku – když <i>h</i> zvětšíme 2×, síla se 2× zvětší.
Přístřešek je v suchu, když je bod <b>nad zelenou čarou</b> a zároveň <b>vlevo od fialové</b>.</p>`,
  theory: `<h3>Zápis do sešitu: Nakloněná rovina a stabilita konstrukce</h3>
<h4>1. Nakloněná rovina</h4>
<p>Nakloněná rovina je rovná plocha skloněná pod úhlem k vodorovné rovině (rampa, střecha, kopec, šroub).<br>
<i>l</i> … délka nakloněné roviny &nbsp; <i>h</i> … výška (převýšení)</p>
<h4>2. Síla na nakloněné rovině</h4>
<p>Tíhová síla <i>F</i><sub>g</sub> působí na těleso svisle dolů. Na nakloněné rovině ho po svahu táhne jen její část:</p>
<p class="formula"><b><i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i></b></p>
<p>→ Čím <b>strmější</b> rovina (větší <i>h</i> při stejné délce <i>l</i>), tím <b>větší</b> síla táhne těleso dolů.<br>
→ Síla <i>F</i> je <b>přímo úměrná</b> výšce <i>h</i>: když <i>h</i> zvětšíme 2×, síla se 2× zvětší.<br>
Naopak: když těleso táhneme <b>nahoru</b>, pomůže nám co nejmírnější (dlouhá) rovina – menší síla, ale delší dráha (zlaté pravidlo mechaniky).</p>
<h4>3. Proč stéká voda ze střechy</h4>
<p>Na vodu na střeše působí síla <i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i>. Listy a drsný povrch vodu trochu drží.
Voda steče, jen když je <i>F</i> dost velká, tedy když je střecha <b>dost strmá</b> (poměr <i>h</i> : <i>l</i> je dost velký).</p>
<h4>4. Kolik střecha zakryje (Pythagorova věta)</h4>
<p>Plachta délky <i>l</i>, zvednutá o <i>h</i>, zakryje vodorovně jen: <span class="formula"><b><i>c</i> = √(<i>l</i><sup>2</sup> − <i>h</i><sup>2</sup>)</b></span><br>
→ Čím strmější střecha, tím <b>menší</b> plochu zakryje. Musíme najít <b>rozumný kompromis</b>.</p>
<h4>5. Stabilita konstrukce – tuhost trojúhelníku</h4>
<p>Obdélníkový rám ze 4 tyčí se pod bočním tlakem (vítr) <b>zkosí</b> na kosodélník – úhly v rozích se mohou měnit.<br>
<b>Trojúhelník je tuhý</b>: ze tří stran daných délek jde sestavit jen jeden trojúhelník, jeho tvar se nemůže změnit.<br>
Proto se rámy zpevňují <b>šikmou vzpěrou</b> (úhlopříčkou) – rám se tím rozdělí na trojúhelníky (mosty, jeřáby, střešní krovy, stožáry).</p>
<h4>6. Řešený příklad</h4>
<p>Plachta <i>l</i> = 2&nbsp;m, chceme zakrýt <i>d</i> = 1,6&nbsp;m, voda steče při <i>h</i> : <i>l</i> ≥ 0,5.<br>
Odtok: <i>h</i> ≥ 0,5 · 2&nbsp;m = <b>1&nbsp;m</b><br>
Krytí: √((2&nbsp;m)<sup>2</sup> − <i>h</i><sup>2</sup>) ≥ 1,6&nbsp;m → <i>h</i><sup>2</sup> ≤ 4&nbsp;m<sup>2</sup> − 2,56&nbsp;m<sup>2</sup> = 1,44&nbsp;m<sup>2</sup> → <i>h</i> ≤ <b>1,2&nbsp;m</b><br>
Vyhovuje převýšení od 1&nbsp;m do 1,2&nbsp;m. Pro 1&nbsp;kg vody při <i>h</i> = 1&nbsp;m: <i>F</i> = 10&nbsp;N · 1&nbsp;m : 2&nbsp;m = <b>5&nbsp;N</b>.</p>`,

  create(ctx) {
    const v = ctx.variant;
    let p: PristresekParams = pristresek.defaultParams(v);
    let sx = 0; // shear of the frame at the top [m]
    const scene = ctx.root;
    // Pebbles only on the flat sand of the site (r < 6) and off the shelter's footprint.
    scene.add(pebbles(5, 40, -5.5, 5.5, -4, 3, (x, z) => (Math.abs(x) < 2.2 && Math.abs(z) < 1.4) || x * x + z * z > 5.5 * 5.5));

    // ----- protected space: mat, supply crate (own material: it darkens when wet), radio -----
    scene.add(at(box(v.d, 0.02, 1.8, 0xbfa659), 0, 0.01, 0));
    const crateMat = ownMat(CRATE_C);
    const bandMat = ownMat(CRATE_C);
    const crateG = new Group();
    crateG.add(at(box(0.6, 0.4, 0.5, crateMat), 0, 0.2, 0));
    for (const y of [0.05, 0.35]) crateG.add(at(box(0.62, 0.05, 0.52, bandMat), 0, y, 0));
    crateG.add(at(box(0.615, 0.03, 0.515, bandMat), 0, 0.2, 0));
    crateG.position.set(-0.4, 0.02, -0.2);
    scene.add(crateG);
    const radio = new Group();
    radio.add(at(box(0.42, 0.2, 0.3, 0x33522e), 0, 0.1, 0));
    radio.add(at(box(0.16, 0.1, 0.01, 0x1f2a1c), -0.08, 0.11, 0.152));
    for (const x of [0.07, 0.14]) {
      const knob = at(box(0.04, 0.04, 0.03, 0x1a1a1a), x, 0.12, 0.155);
      radio.add(knob);
    }
    radio.add(rod(new Vector3(0.15, 0.2, -0.08), new Vector3(0.2, 0.62, -0.08), 0.008, 0x2a2a2a, 4));
    radio.position.set(0.45, 0.02, 0.1);
    scene.add(radio);
    const puddle = at(box(0.5, 0.012, 1.6, mat(0x4d8cff, { opacity: 0.7 })), -0.1, 0.026, 0);
    puddle.castShadow = false;
    scene.add(puddle);

    // ----- frame: four posts, horizontal bars (brace 1), diagonal braces (brace 2) -----
    const posts = [-1, 1, -1, 1].map(() => rod(new Vector3(), new Vector3(0, 1, 0), 0.05, POST_C, 7));
    const postX = [-v.d / 2, v.d / 2, -v.d / 2, v.d / 2];
    const postZ = [-ZW, -ZW, ZW, ZW];
    const bars = [-ZW, ZW].map(() => rod(new Vector3(), new Vector3(1, 0, 0), 0.035, BRACE_C, 6));
    const diags = [-ZW, ZW].map(() => rod(new Vector3(), new Vector3(1, 0, 0), 0.035, BRACE_C, 6));
    scene.add(...posts, ...bars, ...diags);

    // ----- roof sheet of palm leaves: length l along the local x axis, low edge at local −l/2 -----
    const roof = new Group();
    const strips = 7;
    for (let i = 0; i < strips; i++) {
      const w = v.l / strips;
      const s = box(w * 1.12, 0.04, ROOF_DEPTH, i % 2 ? PAL.leaf : 0x338c38);
      s.position.set(-v.l / 2 + w * (i + 0.5), i % 2 ? 0.004 : 0, 0);
      roof.add(s);
    }
    const tipRng = rng(17);
    for (let k = 0; k < 9; k++) {
      // Leaf tips hanging over the low edge.
      const tip = box(0.16, 0.02, 0.12, k % 2 ? PAL.leafLight : PAL.leaf);
      tip.position.set(-v.l / 2 - 0.05, -0.01, -ROOF_DEPTH / 2 + 0.13 + (k * (ROOF_DEPTH - 0.26)) / 8);
      tip.rotation.set(0, (tipRng() - 0.5) * 0.6, 0.35);
      roof.add(tip);
    }
    scene.add(roof);

    // ----- h marker (idle only): reference line at the low edge's height and the rise h -----
    const marker = new Group();
    const mBase = rod(new Vector3(), new Vector3(1, 0, 0), 0.012, 0x1d2733, 4);
    const mRise = rod(new Vector3(), new Vector3(0, 1, 0), 0.018, PAL.red, 4);
    const mCapLo = box(0.14, 0.015, 0.015, PAL.red);
    const mCapHi = box(0.14, 0.015, 0.015, PAL.red);
    const mLabel = label("*h*", { size: 0.2, color: "#b03020" });
    marker.add(mBase, mRise, mCapLo, mCapHi, mLabel);
    for (const m of [mBase, mRise, mCapLo, mCapHi]) m.castShadow = false;
    scene.add(marker);

    // ----- wind arrows and rain -----
    const winds = [0, 1, 2, 3, 4].map(() => new Arrow(0xd9e6ff, 0.025));
    scene.add(...winds);
    const drops = Array.from({ length: N_DROPS }, () => {
      const m = ball(0.025, mat(DROP_C, { emissive: DROP_C, emissiveIntensity: 0.15 }), 0);
      m.castShadow = false;
      m.scale.y = 1.8;
      m.visible = false;
      scene.add(m);
      return m;
    });
    const kstav: K[] = new Array<K>(N_DROPS).fill(K.Fall);

    const tl = new Timeline();

    const cover = () => Math.max(0.05, pristresekCover(v, p.h));
    const roofY = (x: number) => {
      const c = cover();
      return Y0 + (p.h * (x + c / 2)) / c;
    };
    /** Height of a post top: on the roof line, but never above the high edge or below the low one. */
    const postTop = (x: number) => clamp(roofY(x), Y0, Y0 + p.h);

    const a = new Vector3();
    const b = new Vector3();
    function geometry(): void {
      const c = cover();
      for (let i = 0; i < 4; i++) {
        alignBetween(posts[i], a.set(postX[i], 0, postZ[i]), b.set(postX[i] + sx, postTop(postX[i]), postZ[i]));
      }
      roof.position.set(sx, Y0 + p.h / 2, 0);
      roof.rotation.z = Math.atan2(p.h, c);
      const yb = 0.7;
      const tl0 = postTop(-v.d / 2);
      const tr0 = postTop(v.d / 2);
      for (let i = 0; i < 2; i++) {
        const z = i === 0 ? -ZW : ZW;
        bars[i].visible = p.brace === 1;
        alignBetween(bars[i], a.set(-v.d / 2 + (sx * yb) / tl0, yb, z), b.set(v.d / 2 + (sx * yb) / tr0, yb, z));
        diags[i].visible = p.brace === 2;
        alignBetween(diags[i], a.set(-v.d / 2, 0, z), b.set(v.d / 2 + sx, tr0, z));
      }
      // Marker in front of the high edge.
      const xm = c / 2 + 0.3;
      const zm = ROOF_DEPTH / 2 + 0.1;
      alignBetween(mBase, a.set(-c / 2, Y0, zm), b.set(xm + 0.07, Y0, zm));
      alignBetween(mRise, a.set(xm, Y0, zm), b.set(xm, Y0 + p.h, zm));
      mCapLo.position.set(xm, Y0, zm);
      mCapHi.position.set(xm, Y0 + p.h, zm);
      mLabel.position.set(xm + 0.32, Y0 + p.h / 2, zm);
    }

    let hText = "";
    function setMarkerText(): void {
      const t = `h = ${f2(p.h)} m`;
      if (t === hText) return;
      hText = t;
      const next = label(t, { size: 0.2, color: "#b03020" });
      mLabel.material.map?.dispose();
      mLabel.material.dispose();
      mLabel.material = next.material;
      mLabel.scale.copy(next.scale);
    }

    function setWet(wet: boolean): void {
      puddle.visible = wet;
      crateMat.color.set(wet ? CRATE_WET : CRATE_C);
      bandMat.color.set(wet ? CRATE_WET : CRATE_C).multiplyScalar(0.7);
    }

    function setWind(t: number | null): void {
      winds.forEach((w, i) => {
        w.visible = t !== null;
        if (t === null) return;
        const y = 0.4 + 0.4 * i;
        w.set(a.set(-4.5 + ((t * 3 + y) % 3), y, -0.5 + 0.25 * i), b.set(1.2, 0, 0));
      });
    }

    function hideDrops(): void {
      for (const d of drops) d.visible = false;
    }

    // ----- rain simulation (legacy rules, fixed 60 Hz step, seeded so every client sees the same storm) -----
    let rand = rng(1);
    let mokro = 0;
    let simT = 0;
    function spawn(i: number): void {
      drops[i].position.set(-1.9 + 3.8 * rand(), 3 + 1.5 * rand(), -0.9 + 1.8 * rand());
      drops[i].visible = true;
      kstav[i] = K.Fall;
    }
    function rainStep(drains: boolean): void {
      simT += DT;
      const c = cover();
      const land = (i: number) => {
        if (simT < RAIN_SPAWN_S) spawn(i);
        else drops[i].visible = false;
      };
      for (let i = 0; i < N_DROPS; i++) {
        const k = drops[i];
        if (!k.visible) continue;
        const q = k.position;
        switch (kstav[i]) {
          case K.Fall:
            q.y -= 4 * DT;
            if (Math.abs(q.x) <= c / 2 && q.y <= roofY(q.x) + 0.03) {
              q.y = roofY(q.x) + 0.03;
              kstav[i] = drains ? K.Run : K.Sit;
            } else if (q.y <= 0.03) {
              if (Math.abs(q.x) < v.d / 2) mokro++;
              land(i);
            }
            break;
          case K.Run:
            q.x -= 1.5 * DT;
            q.y = roofY(q.x) + 0.03;
            if (q.x < -c / 2) kstav[i] = K.Drip;
            break;
          case K.Sit:
            if (rand() < 0.04) kstav[i] = K.Leak;
            break;
          case K.Drip:
            q.x -= 0.6 * DT;
            q.y -= 4 * DT;
            if (q.y <= 0.03) land(i);
            break;
          case K.Leak:
            q.y -= 4 * DT;
            if (q.y <= 0.03) {
              mokro++;
              land(i);
            }
            break;
        }
      }
      if (mokro > WET_COUNT) setWet(true);
    }

    function idle(): void {
      tl.cancel();
      sx = 0;
      setWind(null);
      hideDrops();
      setWet(false);
      marker.visible = true;
      geometry();
    }

    // ----- controls -----
    const slH = slider({
      label: "Převýšení střechy (o kolik je vysoký okraj výš)",
      min: PRISTRESEK.H_MIN,
      max: PRISTRESEK.H_MAX,
      step: PRISTRESEK.H_STEP,
      value: p.h,
      format: (x) => `převýšení &nbsp; <i>h</i> = <b>${f2(x)}&nbsp;m</b>`,
      onInput: (x) => ctx.setParams({ ...p, h: x }),
    });
    const chBrace = choice({
      label: "Výztuha rámu",
      options: [...VYZTUHY],
      value: p.brace,
      onChange: (i) => ctx.setParams({ ...p, brace: i as 0 | 1 | 2 }),
    });
    const controls = h("div", { class: "ctl-group" }, slH.el, chBrace.el);

    setMarkerText();
    idle();

    return {
      camera: { position: [-2.2, 3.5, 6.8], target: [-0.4, 1.1, 0], fov: 45, minDistance: 3.5, maxDistance: 12 },
      controls,
      info: () =>
        taskHtml({
          story: `Blíží se ${v.dest} a silný vítr. Z rámu a plachty z palmových listů postavte přístřešek, pod kterým zásoby a vysílačka zůstanou v suchu.`,
          given: [
            { label: "délka střešní plachty", value: v.hard ? q("l", String(Math.round(v.l * 100)), "cm") : q("l", f2(v.l), "m") },
            { label: "šířka chráněného prostoru", value: v.hard ? q("d", String(Math.round(v.d * 100)), "cm") : q("d", f2(v.d), "m") },
            { label: "voda steče, jen když", value: `<i>h</i> : <i>l</i> ≥ ${f2(v.minPomer)}` },
          ],
          goal: "Nastavte převýšení střechy a výztuhu rámu tak, aby rám vydržel vítr, voda stekla a plachta zakryla celý prostor.",
          hint: v.hard ? undefined : "Nízký okraj střechy je ve výšce 1&nbsp;m, vysoký okraj o <i>h</i> výš.",
        }),
      setParams(np) {
        p = np;
        slH.set(p.h);
        chBrace.set(p.brace);
        setMarkerText();
        if (!tl.running) geometry();
      },
      setLocked(locked) {
        slH.setDisabled(locked);
        chBrace.setDisabled(locked);
      },
      play(o, pp) {
        p = pp;
        idle();
        marker.visible = false;
        const W = PRISTRESEK.WIND_S;
        if (o.result === "vitr")
          return tl.run([
            {
              dur: W,
              tick: (s, t) => {
                sx = Math.min(SHEAR_MAX, (SHEAR_MAX * t) / W);
                setWind(s >= 1 ? null : t);
                geometry();
              },
            },
          ]);
        const drains = o.result !== "odtok";
        return tl.run([
          {
            dur: W,
            tick: (s, t) => {
              sx = s >= 1 ? 0 : 0.03 * Math.sin(20 * t) * Math.max(0, 1 - t / W);
              setWind(s >= 1 ? null : t);
              geometry();
              if (s >= 1) {
                ctx.live("Rám vydržel vítr. Začíná pršet…", "work");
                rand = rng(7 + ctx.variantIndex);
                mokro = 0;
                simT = 0;
                for (let i = 0; i < N_DROPS; i++) spawn(i);
              }
            },
          },
          {
            dur: PRISTRESEK.RAIN_S,
            tick: (s, t) => {
              while (simT + DT <= t + 1e-9) rainStep(drains);
              if (s >= 1) {
                hideDrops();
                setWet(o.result !== "ok");
              }
            },
          },
        ]);
      },
      showEnd(o, pp) {
        p = pp;
        idle();
        marker.visible = false;
        sx = o.result === "vitr" ? SHEAR_MAX : 0;
        setWet(o.result === "kryti" || o.result === "odtok");
        geometry();
      },
      reset() {
        idle();
      },
      update(dt) {
        tl.update(dt);
      },
      graph(gp) {
        const Fp = PRISTRESEK.G_VODA * v.minPomer;
        const hm = pristresekHMax(v);
        return {
          title: "<b>Čím strmější střecha, tím větší síla táhne vodu dolů</b>",
          xtitle: "převýšení střechy &nbsp; <i>h</i>/m",
          ytitle: "síla táhnoucí 1&nbsp;kg vody po střeše &nbsp; <i>F</i>/N",
          xmin: 0,
          xmax: PRISTRESEK.H_MAX,
          ymin: 0,
          ymax: 11,
          series: [
            { kind: "line", color: GC.blue, width: 3, label: "síla <i>F</i> = <i>F</i><sub>g</sub> · <i>h</i> : <i>l</i>", points: [[0, 0], [v.l, PRISTRESEK.G_VODA]] },
            { kind: "line", color: GC.green, width: 2, label: "potřebná síla, aby voda stekla", points: [[0, Fp], [PRISTRESEK.H_MAX, Fp]] },
            { kind: "line", color: GC.purple, width: 2, label: "hranice krytí (víc už plachta nezakryje)", points: [[hm, 0], [hm, PRISTRESEK.G_VODA]] },
            { kind: "dots", color: GC.orange, radius: 7, label: "vaše střecha", points: [[gp.h, pristresekForce(v, gp.h)]] },
          ],
        };
      },
      dispose() {
        tl.cancel();
      },
    };
  },
};
