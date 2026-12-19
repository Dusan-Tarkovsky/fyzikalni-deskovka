// Stanoviště 1 – Jednozvratná páka: scene, controls, graph and notes. Reference implementation of the
// StationClient contract (rules: shared/stations/paka.ts).
import { Group, Plane, Raycaster, Vector2, Vector3 } from "three";
import { clamp, f0, f2, smoothstep } from "../../shared/format";
import { paka, PAKA, pakaA1, pakaForce, pakaLift, type PakaOutcome, type PakaParams, type PakaVariant } from "../../shared/stations/paka";
import { Arrow, PAL, at, box, crate, cyl, label, pebbles, rock } from "../render/kit";
import { slider } from "../ui/controls";
import { h } from "../ui/dom";
import { gText, nu, q, taskHtml } from "../ui/task";
import { GC, sample } from "../ui/graph";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const CH = 0.35; // crate height
const Y_BAR = 0.64; // bar axis at rest
const Z_BAR = 0.75; // the bar lies in front of the motor
const BAR_T = 0.12;
const CRATE_Z_END = 2.3;

export const pakaClient: StationClient<PakaVariant, PakaParams, PakaOutcome> = {
  def: paka,
  actionLabel: "Zvednout",
  idleStatus: "Umístěte balvan, zvolte délku tyče a stiskněte Zvednout.",
  runningStatus: (o) => (o.result === "sila" ? "Tlačíte ze všech sil…" : "Zvedáme…"),
  graphText: `<h4>Jak číst graf</h4>
<ul>
<li><b style="color:${GC.blue}">Modrá křivka</b> – jakou sílu potřebujete, když tlačíte v dané vzdálenosti od balvanu.</li>
<li><b style="color:${GC.red}">Červená čára</b> – tíhová síla motoru (tolik byste zvedali bez páky).</li>
<li><b style="color:${GC.green}">Zelená čára</b> – největší síla vašeho týmu.</li>
<li><b style="color:${GC.orange}">Oranžový bod</b> – vaše tyč.</li>
</ul>
<p>Potřebná síla a rameno síly jsou <b>nepřímo úměrné</b>: když rameno <i>a</i><sub>2</sub> zvětšíme 2×, potřebná síla se 2× zmenší.
Když tlačíme blíž k ose, než leží břemeno (<i>a</i><sub>2</sub> &lt; <i>a</i><sub>1</sub>), potřebná síla je <b>větší než tíhová síla</b> motoru – páka nepomáhá.
Tým uspěje tam, kde je modrá křivka <b>pod</b> zelenou čárou.</p>`,
  theory: `<h3>Zápis do sešitu: Páka</h3>
<h4>1. Co je páka</h4>
<p>Páka je tuhá tyč, která se může otáčet kolem pevného bodu – <b>osy otáčení</b> (opory). Pomocí páky zvedneme těžké břemeno menší silou.</p>
<h4>2. Druhy pák</h4>
<ul>
<li><b>Dvojzvratná páka</b> – osa otáčení je <u>mezi</u> břemenem a silou (houpačka, nůžky, kleště).</li>
<li><b>Jednozvratná páka</b> – osa otáčení je <u>na konci</u> tyče, břemeno i síla jsou na stejné straně od osy (kolečko, louskáček, otvírák na lahve). Tlačíme <u>nahoru</u>, proti tíhové síle břemene.</li>
</ul>
<h4>3. Rameno síly</h4>
<p>Rameno síly je <b>vzdálenost</b> místa, kde síla působí, <b>od osy otáčení</b>. Jednotkou je metr (m).<br>
<i>a</i><sub>1</sub> … rameno břemene (od osy k břemeni)<br>
<i>a</i><sub>2</sub> … rameno síly (od osy k místu, kde tlačíme)</p>
<h4>4. Tíhová síla</h4>
<p class="formula"><i>F</i><sub>g</sub> = <i>m</i> · <i>g</i>, &nbsp;&nbsp; <i>g</i> = 10&nbsp;N/kg</p>
<p>Příklad: motor 200&nbsp;kg → <i>F</i><sub>g</sub> = 200&nbsp;kg · 10&nbsp;N/kg = 2&nbsp;000&nbsp;N</p>
<h4>5. Moment síly</h4>
<p>Otáčivý účinek síly popisuje <b>moment síly</b>: <span class="formula"><i>M</i> = <i>F</i> · <i>a</i></span>, jednotkou je newtonmetr (N·m).<br>
Čím delší rameno, tím větší otáčivý účinek má stejná síla.</p>
<h4>6. Rovnováha na páce (momentová věta)</h4>
<p>Páka je v rovnováze, když jsou momenty obou sil stejně velké:</p>
<p class="formula"><i>F</i><sub>g</sub> · <i>a</i><sub>1</sub> = <i>F</i> · <i>a</i><sub>2</sub></p>
<p>Potřebná síla: <span class="formula"><i>F</i> = <i>F</i><sub>g</sub> · <i>a</i><sub>1</sub> : <i>a</i><sub>2</sub></span><br>
→ Čím <b>blíž</b> je břemeno k ose a čím <b>dál</b> od osy tlačíme, tím <b>menší</b> sílu potřebujeme.</p>
<h4>7. Zlaté pravidlo mechaniky</h4>
<p><i>Co ušetříme na síle, ztratíme na dráze.</i><br>
Když konec tyče zvedneme o výšku <i>h</i>, břemeno se zvedne jen o: <span class="formula"><i>h</i><sub>b</sub> = <i>h</i> · <i>a</i><sub>1</sub> : <i>a</i><sub>2</sub></span><br>
Malá síla = malý zdvih. Velký zdvih = velká síla. Musíme najít <b>rozumný kompromis</b>.</p>
<h4>8. Řešený příklad</h4>
<p>Motor <i>m</i> = 200&nbsp;kg, délka tyče <i>a</i><sub>2</sub> = 2&nbsp;m, balvan (osa) je <i>a</i><sub>1</sub> = 0,5&nbsp;m od motoru, konec tyče zvedneme o <i>h</i> = 1&nbsp;m.<br>
<i>F</i><sub>g</sub> = 200&nbsp;kg · 10&nbsp;N/kg = 2&nbsp;000&nbsp;N<br>
<i>F</i> = 2&nbsp;000&nbsp;N · 0,5&nbsp;m : 2&nbsp;m = <b>500&nbsp;N</b><br>
<i>h</i><sub>b</sub> = 1&nbsp;m · 0,5&nbsp;m : 2&nbsp;m = 0,25&nbsp;m = <b>25&nbsp;cm</b></p>`,

  create(ctx) {
    // The plane must be bound to world coordinates for dragging: the root is placed and rotated on the island.
    const toLocal = (wp: Vector3) => ctx.root.worldToLocal(wp.clone());
    const v = ctx.variant;
    let p: PakaParams = paka.defaultParams(v);
    let theta = 0;
    const scene = ctx.root;
    scene.add(pebbles(3, 70, -6, 6, -4, 2.2, (x, z) => Math.abs(z - Z_BAR) < 0.5 || (Math.abs(x) < 0.6 && Math.abs(z) < 0.5)));

    // Measuring tape on the sand: ticks every 0.5 m, labels every metre, 0 under the motor grip.
    const tape = new Group();
    tape.add(at(box(10, 0.008, 0.02, 0x4a4a4a), 0, 0.004, 1.1));
    for (let k = -10; k <= 10; k++) {
      const x = k * 0.5;
      const major = k % 2 === 0;
      const t = box(major ? 0.03 : 0.02, 0.01, major ? 0.3 : 0.15, major ? 0x3a3a3a : 0x5a5a5a);
      t.position.set(x, 0.005, major ? 1.25 : 1.2);
      tape.add(t);
      if (major) {
        const l = label(`${f0(Math.abs(x))} m`, { size: 0.17, background: null, color: "#2a2a2a" });
        l.position.set(x, 0.12, 1.6);
        tape.add(l);
      }
    }
    scene.add(tape);

    // Supply crate under the motor (slides out towards the viewer on success).
    const crateG = crate(0.75, CH, 0.65);
    const sign = box(0.01, 0.14, 0.14, PAL.white);
    sign.position.set(0.38, CH / 2, 0);
    const cross1 = box(0.012, 0.1, 0.035, PAL.red);
    cross1.position.set(0.386, CH / 2, 0);
    const cross2 = box(0.012, 0.035, 0.1, PAL.red);
    cross2.position.set(0.386, CH / 2, 0);
    crateG.add(sign, cross1, cross2);
    crateG.userData.storyItem = true; // shown by the scene after solving instead (ui/station-scene.ts): hidden meanwhile
    scene.add(crateG);

    // Plane engine.
    const motor = new Group();
    const block = box(0.9, 0.5, 0.8, 0x6b737b);
    block.position.y = CH + 0.25;
    motor.add(block);
    for (let k = 0; k < 3; k++)
      for (const zz of [-0.22, 0.22]) {
        const c = cyl(0.11, 0.24, 0x9aa0a8, 8);
        c.position.set(-0.3 + 0.3 * k, CH + 0.62, zz);
        motor.add(c);
      }
    const top = box(0.95, 0.06, 0.85, 0xbf3a2a);
    top.position.y = CH + 0.77;
    const shaft = cyl(0.06, 0.3, 0x4a4a4a, 8);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(0.6, CH + 0.28, 0);
    const fly = cyl(0.16, 0.06, 0x2f2f2f, 10);
    fly.rotation.z = Math.PI / 2;
    fly.position.set(0.75, CH + 0.28, 0);
    const grip = box(0.2, 0.12, 0.48, 0xd9a619);
    grip.position.set(0, Y_BAR + BAR_T / 2 + 0.06, 0.64);
    const gripPlate = box(0.3, 0.3, 0.05, 0xd9a619);
    gripPlate.position.set(0, Y_BAR + BAR_T / 2 + 0.06, 0.4);
    motor.add(top, shaft, fly, grip, gripPlate);
    scene.add(motor);

    // Boulder (fulcrum) with a red pivot pin; its top touches the bar's underside.
    const boulder = new Group();
    const stone = rock(0.5, 0.36, 0.4, 21, 0x9a948a, 1);
    stone.geometry.computeBoundingBox();
    stone.position.y = Y_BAR - BAR_T / 2 - stone.geometry.boundingBox!.max.y;
    const stone2 = rock(0.3, 0.22, 0.28, 22, 0x857f76);
    stone2.position.set(-0.3, 0.12, 0.15);
    boulder.add(stone, stone2);
    const pin = cyl(0.025, 0.26, PAL.red, 8);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(0, Y_BAR, -0.0);
    boulder.add(pin);
    scene.add(boulder);

    const bar = box(1, BAR_T, 0.16, 0x8c5a2e);
    scene.add(bar);
    const arrow = new Arrow(PAL.orange, 0.04);
    scene.add(arrow);
    const arrowLabel = label("*F*", { size: 0.22, color: "#c05a00" });
    scene.add(arrowLabel);

    const tl = new Timeline();

    function geometry(): void {
      const dir = new Vector3(Math.cos(theta), Math.sin(theta), 0);
      const P = new Vector3(p.xB, Y_BAR, Z_BAR);
      bar.scale.x = p.L + 0.15;
      bar.rotation.z = theta;
      bar.position.copy(P).addScaledVector(dir, (p.L - 0.15) / 2);
      boulder.position.set(p.xB, 0, Z_BAR);
      motor.position.y = pakaLift(p, theta);
      const end = P.clone().addScaledVector(dir, p.L).add(new Vector3(0, BAR_T / 2, 0));
      arrow.set(end, new Vector3(0, 0.9, 0));
      arrowLabel.position.copy(end).add(new Vector3(0.18, 0.75, 0));
    }

    // ----- controls -----
    const xbText = (x: number) => `vzdálenost balvanu od motoru: <b>${f2(Math.abs(x))}&nbsp;m</b> (${x < 0 ? "vlevo" : "vpravo"})`;
    const slXb = slider({
      label: "Poloha balvanu (nebo táhněte balvan myší)",
      min: PAKA.XB_MIN,
      max: PAKA.XB_MAX,
      step: PAKA.XB_STEP,
      value: p.xB,
      format: xbText,
      onInput: (x) => ctx.setParams({ ...p, xB: x }),
    });
    const slL = slider({
      label: "Délka tyče",
      min: PAKA.L_MIN,
      max: PAKA.L_MAX,
      step: PAKA.L_STEP,
      value: p.L,
      format: (L) => `<i>L</i> = <b>${f2(L)}&nbsp;m</b>`,
      onInput: (L) => ctx.setParams({ ...p, L }),
    });
    const controls = h("div", { class: "ctl-group" }, slXb.el, slL.el);

    // ----- dragging the boulder along the sand -----
    const ray = new Raycaster();
    const ndc = new Vector2();
    let dragging = false;
    /** Local x where the pointer ray meets the bar's height. */
    const hitX = (e: PointerEvent): number | null => {
      const r = ctx.canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, ctx.camera);
      const plane = new Plane(new Vector3(0, 1, 0), -(ctx.root.getWorldPosition(new Vector3()).y + Y_BAR));
      const hit = ray.ray.intersectPlane(plane, new Vector3());
      return hit ? toLocal(hit).x : null;
    };
    const onDown = (e: PointerEvent) => {
      if (ctx.locked()) return;
      const x = hitX(e);
      const picked = ray.intersectObject(boulder, true).length > 0;
      if (picked || (x !== null && Math.abs(x - p.xB) < 0.5)) {
        dragging = true;
        ctx.setOrbit(false);
        ctx.canvas.setPointerCapture(e.pointerId);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const x = hitX(e);
      if (x === null) return;
      const xB = clamp(Math.round(x * 20) / 20, PAKA.XB_MIN, PAKA.XB_MAX);
      if (xB !== p.xB) ctx.setParams({ ...p, xB });
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      ctx.setOrbit(true);
    };
    ctx.canvas.addEventListener("pointerdown", onDown);
    ctx.canvas.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    geometry();

    return {
      camera: { position: [0.4, 4.3, 7.4], target: [0, 0.7, 0.4], fov: 45, minDistance: 4, maxDistance: 12 },
      controls,
      info: () =>
        taskHtml({
          story: "Utržený motor letadla leží na bedně se zásobami. Tým ho nadzvedne pákou – tyčí opřenou o balvan.",
          given: [
            { label: "hmotnost motoru", value: v.hard ? q("m", f2(v.m / 1000), "t") : q("m", f0(v.m), "kg") },
            { label: "tíhové zrychlení", value: q("g", gText(v.g), "N/kg") },
            { label: "největší síla týmu (tah nahoru na konci tyče)", value: q("F", f0(v.maxSila), "N", "max") },
            { label: "o kolik tým zvedne konec tyče", value: q("h", f2(v.zdvihKonce), "m") },
          ],
          goal: v.hard
            ? `Zvedněte motor aspoň o <b>${nu(f0(v.potrebnyZdvih * 100), "cm")}</b>, aby šla bedna vytáhnout.`
            : `Zvedněte motor aspoň o <b>${nu(f0(v.potrebnyZdvih * 100), "cm")}</b>, aby šla bedna (vysoká ${nu("35", "cm")}) vytáhnout.`,
          hint: "Žlutý úchyt motoru je v bodě 0 měřítka na písku. Vzdálenosti odečítejte na měřítku.",
        }),
      setParams(np) {
        p = np;
        slXb.set(p.xB);
        slL.set(p.L);
        if (!tl.running) geometry();
      },
      setLocked(locked) {
        slXb.setDisabled(locked);
        slL.setDisabled(locked);
        if (locked) onUp();
      },
      play(o) {
        crateG.position.set(0, 0, 0);
        theta = 0;
        geometry();
        if (o.result === "geometrie" || o.result === "kratka") return tl.run([]);
        if (o.result === "sila")
          return tl.run([
            {
              dur: 1.5,
              tick: (_s, t) => {
                theta = ((1.2 * Math.PI) / 180) * Math.abs(Math.sin(30 * t)) * Math.max(0, 1 - t / 1.5);
                geometry();
              },
            },
            {
              dur: 0,
              tick: () => {
                theta = 0;
                geometry();
              },
            },
          ]);
        const lift = {
          dur: 2,
          tick: (s: number) => {
            theta = o.theta * smoothstep(s);
            geometry();
          },
        };
        if (o.result === "zdvih")
          return tl.run([
            lift,
            {
              dur: 1.2,
              tick: (s, t) => crateG.position.set(0, 0, s >= 1 ? 0 : -0.04 * Math.abs(Math.sin(12 * t))),
            },
          ]);
        return tl.run([lift, { dur: 1.5, tick: (s) => crateG.position.set(0, 0, CRATE_Z_END * smoothstep(s)) }]);
      },
      showEnd(o) {
        tl.cancel();
        theta = o.result === "zdvih" || o.result === "ok" ? o.theta : 0;
        crateG.position.set(0, 0, o.result === "ok" ? CRATE_Z_END : 0);
        geometry();
      },
      reset() {
        tl.cancel();
        theta = 0;
        crateG.position.set(0, 0, 0);
        geometry();
      },
      update(dt) {
        tl.update(dt);
      },
      graph(gp) {
        const Fg = (v.m * v.g) / 1000;
        const Fm = v.maxSila / 1000;
        const a = pakaA1(gp);
        return {
          title: "<b>Čím dál od osy tlačíte, tím menší sílu potřebujete</b>",
          xtitle: "rameno síly (vzdálenost od balvanu, kde tým tlačí) &nbsp; <i>a</i><sub>2</sub>/m",
          ytitle: "potřebná síla &nbsp; <i>F</i>/kN &nbsp; (1&nbsp;kN = 1&nbsp;000&nbsp;N)",
          xmin: 0,
          xmax: PAKA.L_MAX,
          ymin: 0,
          ymax: Math.max(Fg, Fm) * 2.2,
          series: [
            { kind: "line", color: GC.blue, width: 3, label: "síla potřebná ke zvednutí motoru", points: a > 0 ? sample((x) => (Fg * a) / x, a / 2, PAKA.L_MAX, 0.05) : [] },
            { kind: "line", color: GC.red, label: "tíhová síla motoru – tolik bychom zvedali bez páky", points: [[0, Fg], [PAKA.L_MAX, Fg]] },
            { kind: "line", color: GC.green, label: "největší síla vašeho týmu", points: [[0, Fm], [PAKA.L_MAX, Fm]] },
            { kind: "dots", color: GC.orange, radius: 7, label: "vaše tyč", points: a > 0 ? [[gp.L, pakaForce(v, gp) / 1000]] : [] },
          ],
        };
      },
      dispose() {
        ctx.canvas.removeEventListener("pointerdown", onDown);
        ctx.canvas.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      },
    };
  },
};
