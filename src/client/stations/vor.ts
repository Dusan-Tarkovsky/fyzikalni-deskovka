// Stanoviště 5 – Vor (Archimédův zákon): scene, controls and notes (rules: shared/stations/vor.ts).
// The station stands on the island's coast (world.ts SITE_SHAPES.vor): beach at y = 0 for x < −0.6, a bank down to the
// lagoon floor on the +x side, the world sea at y ≈ 0. The raft is built at O0 from
// the material pile in front of it and launched +x into the lagoon. Everything of the raft (floats, deck, cargo) lives
// in one group at the raft origin O (floats' bottom), with a tilt pivot 0.3 m above it for capsizing.
import { Group, Quaternion, Vector3 } from "three";
import { f0, f2, f3 } from "../../shared/format";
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
import { Arrow, PAL, at, ball, barrel, box, crate, cyl, disposeTree, label, pebbles, person, rock } from "../render/kit";
import { BEACH_BERM, SITE_SHAPES } from "../render/world";
import { button } from "../ui/controls";
import { h } from "../ui/dom";
import { q as qty, taskHtml } from "../ui/task";
import { Timeline } from "./anim";
import type { StationClient } from "./types";

const SHORE = -0.6; // shoreline (world terrain)
const FLOAT_R = 0.25; // half-width of the widest float (barrel)
/** World terrain height under the site (it depends on local x only); the sea surface is at local y ≈ 0. */
const groundY = (x: number) => SITE_SHAPES.vor.local!(x, 0);
const BEACH_Y = BEACH_BERM; // dry beach under the build site and the pile
const O0 = new Vector3(-2.3, BEACH_Y, 0); // build site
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
  fg: 0xd42a2a,
  fvz: 0x1aa61a,
} as const;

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
<p>Na každé těleso ponořené do kapaliny působí kapalina silou svisle <b>vzhůru</b> – vztlakovou silou <i>F</i><sub>vz</sub>.</p>
<h4>2. Archimédův zákon</h4>
<p><i>Těleso ponořené do kapaliny je nadlehčováno vztlakovou silou, jejíž velikost se rovná velikosti tíhové síly kapaliny stejného objemu, jako je ponořená část tělesa.</i></p>
<p class="formula"><b><i>F</i><sub>vz</sub> = <i>V</i> · <i>ρ</i><sub>k</sub> · <i>g</i></b></p>
<p><i>V</i> … objem ponořené části tělesa (v m³), &nbsp; <i>ρ</i><sub>k</sub> … hustota kapaliny (v kg/m³), &nbsp; <i>g</i> = 10&nbsp;N/kg</p>
<h4>3. Potopí se, vznáší se, nebo plove?</h4>
<ul>
<li><i>F</i><sub>g</sub> &gt; <i>F</i><sub>vz</sub> … těleso <b>klesá ke dnu</b>, <i>ρ</i><sub>t</sub> &gt; <i>ρ</i><sub>k</sub></li>
<li><i>F</i><sub>g</sub> = <i>F</i><sub>vz</sub> při úplném ponoření … těleso se <b>vznáší</b>, <i>ρ</i><sub>t</sub> = <i>ρ</i><sub>k</sub></li>
<li>těleso <b>plove</b>, když se vynoří jen tolik, aby <i>F</i><sub>vz</sub> = <i>F</i><sub>g</sub>, <i>ρ</i><sub>t</sub> &lt; <i>ρ</i><sub>k</sub></li>
</ul>
<h4>4. Vor</h4>
<p>Plováky vytlačí nejvýše objem <i>V</i> a dají největší vztlakovou sílu <i>F</i><sub>vz,max</sub> = <i>V</i> · <i>ρ</i><sub>k</sub> · <i>g</i>.<br>
Vor neklesne ke dnu, když <b><i>F</i><sub>vz,max</sub> ≥ <i>F</i><sub>g</sub></b> = <i>m</i><sub>celk</sub> · <i>g</i>.<br>
Pro bezpečnou plavbu potřebujeme <b>rezervu</b> – plováky nesmí být ponořené celé, jinak vlny zaplaví palubu.</p>
<h4>5. Příklad</h4>
<p>4 sudy po 0,2&nbsp;m³: <i>V</i> = 0,8&nbsp;m³, mořská voda <i>ρ</i><sub>k</sub> = 1&nbsp;025&nbsp;kg/m³<br>
<i>F</i><sub>vz,max</sub> = 0,8&nbsp;m³ · 1&nbsp;025&nbsp;kg/m³ · 10&nbsp;N/kg = <b>8&nbsp;200&nbsp;N</b><br>
hmotnost: plošina 60&nbsp;kg + sudy 60&nbsp;kg + náklad 300&nbsp;kg = 420&nbsp;kg, &nbsp; <i>F</i><sub>g</sub> = 420&nbsp;kg · 10&nbsp;N/kg = <b>4&nbsp;200&nbsp;N</b><br>
8&nbsp;200&nbsp;N je mnohem víc než 4&nbsp;200&nbsp;N → vor bezpečně plove s rezervou.</p>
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
    const root = ctx.root;

    // Rocks along the shoreline (clear of the launch path |z| < 1.4) and pebbles on the beach.
    for (const [z, dx, s, seed] of [
      [-1.9, 0.05, 0.28, 31],
      [-2.5, -0.15, 0.18, 32],
      [-4.1, 0.1, 0.34, 33],
      [-6.2, -0.05, 0.25, 34],
      [4.4, 0.15, 0.2, 37],
    ]) {
      const x = SHORE + dx;
      const r = rock(s * 1.3, s, s, seed, seed % 2 ? PAL.rock : PAL.rockDark, 1);
      r.position.set(x, r.position.y + groundY(x) - s * 0.35, z);
      root.add(r);
    }
    const nearPile = (x: number, z: number) => x > PILE_X0 - 0.5 && x < -0.4 && z > 1.3 && z < 3.8;
    const nearRaft = (x: number, z: number) => Math.abs(x - O0.x) < 1.5 && Math.abs(z) < 1.1;
    root.add(at(pebbles(4, 24, -8, -1, -5, 5, (x, z) => nearPile(x, z) || nearRaft(x, z)), 0, BEACH_Y, 0));

    // Small decorative heap in front (legacy), plus the labels.
    for (const [y, z, col] of [
      [0.08, 2.95, C.kmen],
      [0.08, 3.12, C.kmen],
      [0.22, 3.03, 0x8c5e33],
    ]) {
      const log = cyl(0.08, 0.7, col, 7);
      log.rotation.z = Math.PI / 2;
      log.position.set(-1.95, BEACH_Y + y, z);
      root.add(log);
    }
    root.add(at(barrel(0.15, 0.35, C.sud, true), -1.65, BEACH_Y + 0.175, 3.4));
    root.add(at(box(0.18, 0.24, 0.22, C.kanystr), -2.05, BEACH_Y + 0.12, 3.45));
    root.add(at(label("hromada materiálu", { size: 0.24, color: "#664d1a" }), -3.5, BEACH_Y + 0.1, 3.1));
    root.add(at(label("místo stavby voru", { size: 0.24, color: "#664d1a" }), O0.x, BEACH_Y + 1.5, -0.9));

    // ----- raft -----
    const raft = new Group();
    const tilt = new Group();
    tilt.position.y = PIVOT;
    const body = new Group();
    body.position.y = -PIVOT;
    tilt.add(body);
    raft.add(tilt);
    root.add(raft);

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
    const lblG = label("*F*_{g}", { size: 0.22, color: "#c00000" });
    const lblVz = label("*F*_{vz}", { size: 0.22, color: "#007a00" });
    root.add(arrowG, arrowVz, lblG, lblVz);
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
      const y = Math.max(o.result === "potop" ? 0 : vorDraft(o) * Math.max(0, (u - 0.4) / 0.6), groundY(x + leftFloat));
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
          // Legacy sinks to −1.3 m; a wide raft settles on the bank under its leftmost float instead.
          raft.position.set(launchX, Math.max(-0.6 * t, groundY(launchX + leftFloat) + 0.03), 0);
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

    // ----- controls: one table with the materials, their data, how many are on the pile and +/− buttons -----
    const TYPY = ["sud", "kanystr", "kmen"] as const;
    const countCells = new Map<VorPiece, HTMLElement>();
    const sumV = h("td", { class: "num" });
    const sumM = h("td", { class: "num" });
    const sumN = h("td", { class: "num" });
    function showCounter(): void {
      const s = vorSums(p.pieces);
      for (const pc of TYPY) countCells.get(pc)!.textContent = String(s.pocty[pc]);
      sumV.innerHTML = `<b>${f3(s.V)}</b>`;
      sumM.innerHTML = `<b>${f0(s.m)}</b>`;
      sumN.innerHTML = `<b>${p.pieces.length}</b>/${VOR.MAX_KUSU}`;
      if (v.sklad) for (const pc of TYPY) countCells.get(pc)!.textContent = `${s.pocty[pc]}/${v.sklad[pc]}`;
    }
    const edit = (np: VorParams, msg: string) => {
      if (ctx.locked()) return;
      ctx.setParams(np);
      ctx.live(msg, "neutral");
    };
    const add = (pc: VorPiece) => {
      if (ctx.locked()) return;
      if (p.pieces.length >= VOR.MAX_KUSU) return ctx.live(`Pod vor se vejde nejvýše ${VOR.MAX_KUSU} plováků!`, "warn");
      if (v.sklad && p.pieces.filter((x) => x === pc).length >= v.sklad[pc]) return ctx.live(`Na pláži už žádný další ${VOR_TYPY[pc].nazev} není!`, "warn");
      edit({ pieces: [...p.pieces, pc], built: false }, `Na hromadu přibyl: ${VOR_TYPY[pc].nazev}. Až budete mít vše, stiskněte Sestavit vor.`);
    };
    const remove = (pc: VorPiece) => {
      const i = p.pieces.lastIndexOf(pc);
      if (i < 0) return;
      edit({ pieces: [...p.pieces.slice(0, i), ...p.pieces.slice(i + 1)], built: false }, `Odebráno: ${VOR_TYPY[pc].nazev}.`);
    };
    const pm = (text: string, title: string, fn: () => void) =>
      h("button", { class: "pm", text, title, attrs: { type: "button" }, on: { click: fn } });
    const table = h(
      "table",
      { class: "mat-table" },
      h(
        "thead",
        null,
        h(
          "tr",
          null,
          h("th", { text: "plovák" }),
          h("th", { class: "num", html: "<i>V</i>/m³" }),
          h("th", { class: "num", html: "<i>m</i>/kg" }),
          h("th", { class: "num", text: "kusů" }),
          h("th"),
        ),
      ),
      h(
        "tbody",
        null,
        ...TYPY.map((pc) => {
          const n = h("td", { class: "num" });
          countCells.set(pc, n);
          return h(
            "tr",
            null,
            h("td", { text: VOR_TYPY[pc].nazev }),
            h("td", { class: "num", text: f2(VOR_TYPY[pc].V) }),
            h("td", { class: "num", text: f0(VOR_TYPY[pc].m) }),
            n,
            h("td", { class: "pm-cell" }, pm("−", "Odebrat jeden", () => remove(pc)), pm("+", "Přidat jeden", () => add(pc))),
          );
        }),
      ),
      h("tfoot", null, h("tr", null, h("td", { text: "celkem" }), sumV, sumM, sumN, h("td"))),
    );
    const clearBtn = button("Rozebrat vše", () => edit({ pieces: [], built: false }, "Vše rozebráno. Vyberte materiál tlačítky +."));
    const buildBtn = button("Sestavit vor", () => {
      if (ctx.locked()) return;
      if (p.built) return ctx.live("Vor už stojí. Můžete ho spustit na vodu.", "neutral");
      if (!p.pieces.length) return ctx.live("Nejdřív si vyberte materiál tlačítky +.", "warn");
      ctx.setParams({ ...p, built: true });
    });
    const controls = h(
      "div",
      { class: "ctl-group" },
      h("div", { class: "ctl" }, h("span", { class: "ctl-label", text: "1. Vyberte plováky" }), table),
      h("div", { class: "ctl" }, h("span", { class: "ctl-label", text: "2. Postavte" }), h("div", { class: "segs" }, buildBtn.el, clearBtn.el)),
    );

    showCounter();
    idlePose();

    return {
      camera: { position: [1.7, 4.6, 9.5], target: [-0.6, 0.0, 0.5], fov: 45, minDistance: 4, maxDistance: 18 },
      controls,
      info: () =>
        taskHtml({
          story: `Na obzoru je záchranná loď. Postavte vor z plošiny a plováků. Voda: ${v.voda}.`,
          given: [
            { label: "posádka a zásoby", value: qty("m", f0(v.naklad), "kg", "náklad") },
            { label: "plošina voru", value: qty("m", f0(VOR.M_PLOSINA), "kg", "plošina") },
            { label: "hustota vody", value: qty("ρ", f0(v.rho), "kg/m³", "k") },
            { label: "tíhové zrychlení", value: qty("g", f0(VOR.G), "N/kg") },
            ...(v.sklad
              ? [{ label: "materiál na pláži", value: `${v.sklad.sud}× sud, ${v.sklad.kanystr}× kanystr, ${v.sklad.kmen}× kmen` }]
              : []),
          ],
          goal:
            `Vor musí unést posádku i zásoby <b>s rezervou</b>: největší vztlaková síla výrazně větší než tíhová síla. ` +
            `Nejvýše ${VOR.MAX_KUSU} plováků, rozmístěných souměrně.`,
        }),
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
        for (const b of [clearBtn, buildBtn]) b.setDisabled(locked);
        for (const el of table.querySelectorAll("button")) el.disabled = locked;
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
      update(dt) {
        tl.update(dt);
        buildTl.update(dt);
      },
      dispose() {},
    };
  },
};
