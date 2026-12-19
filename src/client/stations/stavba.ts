// Stanoviště 3 – Stavba přístřešku, stavebnice: the node grid, clicking sticks together, and the load / gale /
// rain test (rules: shared/stations/stavba.ts). Selection and hover are local UI state; only the bars are synced.
import { BoxGeometry, CylinderGeometry, Group, Matrix4, Mesh, Plane, Raycaster, Vector2, Vector3, type Material } from "three";
import { f2 } from "../../shared/format";
import {
  NODES,
  STAVBA,
  jeStrecha,
  nodeJ,
  nodeX,
  nodeY,
  padZateze,
  sousede,
  stavba,
  strechaY,
  volneUzly,
  zatezY,
  type Bar,
  type StavbaOutcome,
  type StavbaParams,
  type StavbaVariant,
} from "../../shared/stations/stavba";
import { Arrow, PAL, alignBetween, at, ball, box, crate, cyl, label, mat, pebbles, rng } from "../render/kit";
import { button, note } from "../ui/controls";
import { h } from "../ui/dom";
import { q, taskHtml } from "../ui/task";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const ZF = 0.45; // front frame (clickable nodes)
const ZB = -0.45; // back frame (copy)
const PICK_R = 0.2; // a click within 20 cm of a node (in the front plane) picks it

const C = {
  peg: 0x59381a,
  node: 0xf2f2f2,
  selected: 0xff8000,
  hover: 0xffd24a,
  front: 0xd9b373,
  back: 0xcca666,
  roof: 0xebebe0,
  mat: 0xbfa659,
  crate: 0x996633,
  wet: 0x664526,
  load: 0xccbf4d,
  rain: 0x4d8cff,
  wind: 0xd9e6ff,
  add: 0x46c35a,
  remove: PAL.orange,
  invalid: PAL.red,
} as const;

const STAVEJTE = "Stavějte: klikněte na bod a pak na sousední bod – vznikne špejle.";

interface BarMesh {
  bar: Bar;
  front: Mesh;
  back: Mesh;
  slab: Mesh | null;
}

interface Drop {
  mesh: Mesh;
  on: boolean;
}

export const stavbaClient: StationClient<StavbaVariant, StavbaParams, StavbaOutcome> = {
  def: stavba,
  actionLabel: "Test prostředí",
  idleStatus: STAVEJTE,
  runningStatus: () => "Pokládáme zátěž na střechu…",

  create(ctx) {
    const v = ctx.variant;
    let p: StavbaParams = stavba.defaultParams(v);
    const scene = ctx.root;
    // Pebbles only on the flat sand of the site (r < 6), clear of the building area.
    scene.add(pebbles(5, 45, -5.5, 5.5, -4, 3, (x, z) => (Math.abs(x) < 2.2 && Math.abs(z) < 1.2) || x * x + z * z > 30));

    // Protected supplies: mat as wide as the band to cover, crate on it (a darker copy when wet), puddle.
    scene.add(at(box(2 * v.kryti, 0.02, 0.8, C.mat), 0, 0.01, 0));
    const crateDry = at(crate(0.5, 0.32, 0.4, C.crate), 0, 0.01, 0);
    const crateWet = at(crate(0.5, 0.32, 0.4, C.wet), 0, 0.01, 0);
    const puddle = at(box(0.8, 0.02, 0.7, mat(C.rain, { opacity: 0.7 })), 0, 0.03, 0);
    puddle.receiveShadow = false;
    scene.add(crateDry, crateWet, puddle);

    // Nodes (front frame); ground pegs also show their back stake.
    const nodes: Mesh[] = [];
    for (let k = 0; k < NODES; k++) {
      const n = ball(0.07, nodeJ(k) === 0 ? C.peg : C.node, 1);
      n.position.set(nodeX(k), nodeY(k), ZF);
      nodes.push(n);
      scene.add(n);
      if (nodeJ(k) === 0) scene.add(at(cyl(0.03, 0.12, C.peg, 6), nodeX(k), -0.04, ZB));
    }
    // Row labels help only while building; labels draw over everything, so they stay hidden in the walking view.
    const rowLabels = new Group();
    scene.add(rowLabels);
    for (let j = 0; j < STAVBA.NY; j++) {
      const l = label(`${j + 1}. řada`, { size: 0.15, color: j >= STAVBA.Y_STRECHA ? "#1f5f2a" : "#3a3a3a" });
      l.position.set(STAVBA.X0 - 0.55, j === 0 ? 0.12 : nodeY(j * STAVBA.NX), ZF);
      rowLabels.add(l);
    }

    // Sticks: unit-length meshes sharing geometry, stretched between the current node positions.
    const rodGeo = new CylinderGeometry(0.03, 0.03, 1, 6);
    const slabGeo = new BoxGeometry(1, 0.02, ZF - ZB + 0.2);
    const mesh = (geo: CylinderGeometry | BoxGeometry, m: Material) => {
      const o = new Mesh(geo, m);
      o.castShadow = o.receiveShadow = true;
      return o;
    };
    const barsG = new Group();
    scene.add(barsG);
    let barMeshes: BarMesh[] = [];
    const ghost = mesh(rodGeo, mat(C.add, { opacity: 0.6 }));
    ghost.castShadow = false;
    ghost.scale.set(1.4, 1, 1.4);
    ghost.visible = false;
    scene.add(ghost);

    // Test effects.
    const winds = Array.from({ length: 5 }, (_, i) => {
      const a = new Arrow(C.wind, 0.025);
      a.userData.y = 0.4 + 0.4 * i;
      a.userData.z = -0.4 + 0.2 * i;
      scene.add(a);
      return a;
    });
    const load = cyl(0.14, 0.18, C.load, 10);
    scene.add(load);
    const dropProto = ball(0.025, C.rain, 0);
    dropProto.castShadow = dropProto.receiveShadow = false;
    dropProto.scale.set(1, 2.2, 1);
    const drops: Drop[] = Array.from({ length: 90 }, () => {
      const m = dropProto.clone();
      scene.add(m);
      return { mesh: m, on: false };
    });

    // Current (animated) node positions.
    const cx = Array.from({ length: NODES }, (_, k) => nodeX(k));
    const cy = Array.from({ length: NODES }, (_, k) => nodeY(k));
    const va = new Vector3();
    const vb = new Vector3();

    function layout(): void {
      for (const b of barMeshes) {
        const [a, c] = b.bar;
        va.set(cx[a], cy[a], ZF);
        vb.set(cx[c], cy[c], ZF);
        alignBetween(b.front, va, vb);
        va.z = vb.z = ZB;
        alignBetween(b.back, va, vb);
        if (b.slab) {
          const dx = cx[c] - cx[a];
          const dy = cy[c] - cy[a];
          b.slab.position.set((cx[a] + cx[c]) / 2, (cy[a] + cy[c]) / 2 + 0.04, 0);
          b.slab.rotation.z = Math.atan2(dy, dx);
          b.slab.scale.x = Math.hypot(dx, dy);
        }
      }
      for (let k = 0; k < NODES; k++) nodes[k].position.set(cx[k], cy[k], ZF);
    }

    function restNodes(): void {
      for (let k = 0; k < NODES; k++) {
        cx[k] = nodeX(k);
        cy[k] = nodeY(k);
      }
    }

    /** Hinged frame shearing over: every used free node moves right and down in proportion to its height. */
    function bortit(s: number, bars: readonly Bar[]): void {
      restNodes();
      for (const k of volneUzly(bars)) {
        cx[k] += 0.9 * s * nodeY(k);
        cy[k] -= 0.55 * s * nodeY(k);
      }
      layout();
    }

    function wobble(sx: number): void {
      for (let k = 0; k < NODES; k++) {
        cx[k] = nodeX(k) + sx * nodeY(k);
        cy[k] = nodeY(k);
      }
      layout();
    }

    function rebuildBars(): void {
      barsG.clear();
      barMeshes = p.bars.map((bar) => {
        const b: BarMesh = {
          bar,
          front: mesh(rodGeo, mat(C.front)),
          back: mesh(rodGeo, mat(C.back)),
          slab: jeStrecha(bar) ? mesh(slabGeo, mat(C.roof)) : null,
        };
        barsG.add(b.front, b.back);
        if (b.slab) barsG.add(b.slab);
        return b;
      });
      layout();
    }

    const loadAt = (x: number, base: number) => load.position.set(x, base + 0.09, 0);
    const setWet = (wet: boolean) => {
      crateDry.visible = !wet;
      crateWet.visible = wet;
      puddle.visible = wet;
    };
    const windsAt = (t: number | null) => {
      for (const a of winds) {
        a.visible = t !== null;
        if (t !== null) a.set(va.set(-4.5 + ((t * 3 + a.userData.y) % 3), a.userData.y, a.userData.z), vb.set(1.2, 0, 0));
      }
    };
    const hideDrops = () => {
      for (const d of drops) d.mesh.visible = d.on = false;
    };

    // ----- selection / hover (local) -----
    let sel = -1;
    let hover = -1;
    let ended = false;

    function paint(): void {
      for (let k = 0; k < NODES; k++) {
        const base = nodeJ(k) === 0 ? C.peg : C.node;
        nodes[k].material = mat(k === sel ? C.selected : k === hover ? C.hover : base);
        nodes[k].scale.setScalar(k === sel || k === hover ? 1.35 : 1);
      }
      ghost.visible = sel >= 0 && hover >= 0 && hover !== sel;
      if (!ghost.visible) return;
      const a = Math.min(sel, hover);
      const b = Math.max(sel, hover);
      const exists = p.bars.some((s) => s[0] === a && s[1] === b);
      ghost.material = mat(exists ? C.remove : sousede(a, b) && p.bars.length < v.spejle ? C.add : C.invalid, { opacity: 0.6 });
      alignBetween(ghost, va.set(cx[sel], cy[sel], ZF), vb.set(cx[hover], cy[hover], ZF));
    }

    function idleScene(): void {
      ended = false;
      restNodes();
      layout();
      load.visible = false;
      windsAt(null);
      hideDrops();
      setWet(false);
    }

    // ----- controls -----
    const counter = note();
    const updateCounter = () =>
      counter.set(`Použito špejlí: <b>${p.bars.length} / ${v.spejle}</b> &nbsp; Volných uzlů: <b>${volneUzly(p.bars).length}</b>`);
    const zbourat = button("Zbourat vše", () => {
      if (ctx.locked()) return;
      sel = -1;
      paint();
      ctx.setParams({ bars: [] });
      ctx.live(STAVEJTE, "neutral");
    });
    const controls = h("div", { class: "ctl-group" }, counter.el, zbourat.el);

    // ----- clicking nodes -----
    // The pointer ray is moved into station-local space (the root is placed and rotated on the island), then meets
    // the front frame plane z = ZF.
    const ray = new Raycaster();
    const plane = new Plane(new Vector3(0, 0, 1), -ZF);
    const ndc = new Vector2();
    const hit = new Vector3();
    const toLocal = new Matrix4();
    const pick = (e: PointerEvent): number => {
      const r = ctx.canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, ctx.camera);
      ray.ray.applyMatrix4(toLocal.copy(ctx.root.matrixWorld).invert());
      if (!ray.ray.intersectPlane(plane, hit)) return -1;
      let best = -1;
      let bd = PICK_R;
      for (let k = 0; k < NODES; k++) {
        const d = Math.hypot(hit.x - nodeX(k), hit.y - nodeY(k));
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      return best;
    };

    function click(k: number): void {
      if (ended) idleScene();
      if (sel < 0) {
        sel = k;
        paint();
        ctx.live("Vybrán bod – klikněte na sousední bod, kam vede špejle (opětovné spojení špejli odebere).", "work");
        return;
      }
      const a = Math.min(sel, k);
      const b = Math.max(sel, k);
      sel = -1;
      paint();
      if (a === b) {
        ctx.live("Výběr zrušen.", "neutral");
        return;
      }
      if (p.bars.some((s) => s[0] === a && s[1] === b)) {
        ctx.setParams({ bars: p.bars.filter((s) => !(s[0] === a && s[1] === b)) });
        ctx.live("Špejle odebrána.", "neutral");
        return;
      }
      if (!sousede(a, b)) {
        ctx.live("Tyhle body špejle nespojí – špejle sahá jen k sousednímu bodu (i šikmo) a na zemi nic nedrží.", "warn");
        return;
      }
      if (p.bars.length >= v.spejle) {
        ctx.live("Došly vám špejle! Nějakou odeberte (klikněte znovu na její dva konce).", "warn");
        return;
      }
      ctx.setParams({ bars: [...p.bars, [a, b]] });
      ctx.live("Špejle přidána.", "neutral");
    }

    let pressing = false;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !ctx.active() || ctx.locked()) return;
      const k = pick(e);
      if (k < 0) return;
      pressing = true;
      ctx.setOrbit(false);
      click(k);
    };
    const onUp = () => {
      if (!pressing) return;
      pressing = false;
      ctx.setOrbit(true);
    };
    const onMove = (e: PointerEvent) => {
      if (!ctx.active()) {
        onLeave();
        return;
      }
      const k = ctx.locked() ? -1 : pick(e);
      ctx.canvas.style.cursor = k >= 0 ? "pointer" : "";
      if (k !== hover) {
        hover = k;
        paint();
      }
    };
    const onLeave = () => {
      if (hover < 0) return;
      hover = -1;
      ctx.canvas.style.cursor = "";
      paint();
    };
    ctx.canvas.addEventListener("pointerdown", onDown);
    ctx.canvas.addEventListener("pointermove", onMove);
    ctx.canvas.addEventListener("pointerleave", onLeave);
    window.addEventListener("pointerup", onUp);

    // ----- rain (visual only; the outcome is already decided) -----
    const RAIN_DT = 1 / 60;
    let rainT = 0;
    let mokro = 0;
    let rand = rng(1);
    const spawn = (d: Drop) => {
      d.mesh.position.set(-2 + 4 * rand(), 3 + 1.5 * rand(), -0.4 + 0.8 * rand());
      d.mesh.visible = d.on = true;
    };
    function rainTo(t: number, bars: readonly Bar[], leaks: boolean): void {
      while (rainT + RAIN_DT <= t) {
        rainT += RAIN_DT;
        const again = rainT < STAVBA.RAIN - 0.5;
        for (const d of drops) {
          if (!d.on) continue;
          const pos = d.mesh.position;
          pos.y -= 4 * RAIN_DT;
          const ys = strechaY(bars, pos.x);
          if (ys !== null && pos.y <= ys + 0.05 && pos.y > ys - 0.2) {
            if (again) spawn(d);
            else d.mesh.visible = d.on = false;
          } else if (pos.y <= 0.03) {
            if (Math.abs(pos.x) < v.kryti && Math.abs(pos.z) < 0.4) mokro++;
            if (again) spawn(d);
            else d.mesh.visible = d.on = false;
          }
        }
      }
      if (leaks && mokro > 8) setWet(true);
    }

    const tl = new Timeline();
    rebuildBars();
    updateCounter();
    idleScene();
    paint();

    return {
      camera: { position: [-1.0, 2.4, 6.4], target: [0.05, 1.25, 0], fov: 45, minDistance: 3.5, maxDistance: 12 },
      controls,
      info: () =>
        taskHtml({
          story: "Blíží se vichřice a liják. Ze špejlí postavte přístřešek, pod kterým zásoby zůstanou v suchu.",
          given: [
            { label: "počet špejlí", value: `nejvýše ${v.spejle}` },
            { label: "spoje", value: "kloubové (tyče se v nich otáčejí)" },
            { label: "šířka pruhu se zásobami", value: q("d", f2(2 * v.kryti), "m") },
          ],
          goal: "Postavte konstrukci, která unese zátěž na střeše, vydrží vichřici a 10&nbsp;s deště a střecha zakryje celý pruh se zásobami.",
          hint:
            "Hnědé body jsou kolíky v zemi, bílé body volné uzly. Špejle spojí jen dva sousední body, i šikmo. " +
            "Střechu tvoří špejle mezi body ve 3. nebo 4. řadě.",
        }),
      setParams(np) {
        p = np;
        updateCounter();
        if (!tl.running) {
          rebuildBars();
          paint();
        }
      },
      setLocked(locked) {
        zbourat.setDisabled(locked);
        if (!locked) return;
        onUp();
        sel = hover = -1;
        ctx.canvas.style.cursor = "";
        paint();
      },
      play(o, pp) {
        tl.cancel();
        p = pp;
        updateCounter();
        rebuildBars();
        idleScene();
        if (o.result === "strecha") return tl.run([]);
        ended = true;
        const y1 = zatezY(pp.bars);
        const collapse = o.result === "zbortil";
        const leaks = o.result === "zatece";
        let shown = -1;
        return tl.run([
          {
            dur: padZateze(pp.bars),
            tick: (s, t) => {
              load.visible = true;
              loadAt(0, s >= 1 ? y1 : STAVBA.DROP_FROM - STAVBA.DROP_V * t);
            },
          },
          { dur: 0, tick: () => ctx.live("Zátěž leží na střeše. Přichází vichřice!", "work") },
          {
            dur: STAVBA.WIND,
            tick: (s, t) => {
              windsAt(s >= 1 ? null : t);
              if (collapse) {
                const q = Math.min(1, t / 1.8) ** 2;
                bortit(q, pp.bars);
                loadAt(1.8 * q, Math.max(0, y1 - 2 * t));
              } else {
                const sx = 0.02 * Math.sin(25 * t) * Math.max(0, 1 - t / 2);
                wobble(s >= 1 ? 0 : sx);
                loadAt(s >= 1 ? 0 : sx * y1, y1);
              }
            },
          },
          ...(collapse
            ? []
            : [
                {
                  dur: 0,
                  tick: () => {
                    rand = rng(1);
                    rainT = 0;
                    mokro = 0;
                    drops.forEach(spawn);
                  },
                },
                {
                  dur: STAVBA.RAIN,
                  tick: (s: number, t: number) => {
                    rainTo(t, pp.bars, leaks);
                    const sec = Math.floor(t);
                    if (s < 1 && sec !== shown) {
                      shown = sec;
                      ctx.live(`Konstrukce drží! Prší… přístřešek stojí už ${sec} s z 10 s`, "work");
                    }
                    if (s >= 1) {
                      hideDrops();
                      setWet(leaks);
                    }
                  },
                },
              ]),
        ]);
      },
      showEnd(o, pp) {
        tl.cancel();
        p = pp;
        updateCounter();
        rebuildBars();
        idleScene();
        if (o.result === "strecha") return;
        ended = true;
        load.visible = true;
        if (o.result === "zbortil") {
          bortit(1, pp.bars);
          loadAt(1.8, 0);
        } else {
          loadAt(0, zatezY(pp.bars));
          setWet(o.result === "zatece");
        }
      },
      reset() {
        tl.cancel();
        rebuildBars();
        idleScene();
        sel = -1;
        paint();
      },
      update(dt) {
        rowLabels.visible = ctx.active();
        tl.update(dt);
      },
      dispose() {
        tl.cancel();
        ctx.canvas.removeEventListener("pointerdown", onDown);
        ctx.canvas.removeEventListener("pointermove", onMove);
        ctx.canvas.removeEventListener("pointerleave", onLeave);
        window.removeEventListener("pointerup", onUp);
        ctx.canvas.style.cursor = "";
        if (pressing) ctx.setOrbit(true);
      },
    };
  },
};
