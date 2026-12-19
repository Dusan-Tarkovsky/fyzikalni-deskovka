// The rescue finale (about 24 s + credits), played once per group member after the raft station is solved: the raft
// with the castaways sails out of the lagoon over the shallows to the rescue ship "Aurora", the crew cheers, the
// castaways climb aboard, the ship turns its stern to the island and sails home while the credits roll (group, time,
// crew, what they managed). Borrows the island's scene like the intro (people and stations hidden).
import { Group, Vector3, type Object3D, type Scene } from "three";
import { PAL, at, barrel, box, cyl, disposeTree, person } from "../render/kit";
import type { CameraSpec, Stage, StageView } from "../render/stage";
import { siteToWorld, type World } from "../render/world";
import { h } from "./dom";

const T_SIDE = 6; // side shot of the raft over the shallows
const T_BOARD = 12; // alongside the ship, the castaways climb aboard
const T_SAIL = 16.5; // the ship sails off
const T_STERN = 20.5; // from the stern: the island falls behind
const T_CREDITS = 22;
const CREDITS_S = 26; // how long the credits roll

const LINES: [number, number, string][] = [
  [0.4, 5.8, "Vor drží! Trosečníci vyplouvají z laguny…"],
  [6, 11.8, "…přes mělčinu, kam by se velká loď nedostala. Za ní už čeká Aurora."],
  [12, 16.3, "„Vítejte na palubě, trosečníci! Tohle byla parádní práce.“"],
  [16.6, 21.8, "Lodní siréna zahouká a ostrov pomalu mizí za obzorem. Jste zachráněni!"],
];

const ss = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export interface RescueCredits {
  group: string;
  /** "mm:ss" from the start of the game to the escape, or null. */
  time: string | null;
  members: { name: string; color: number }[];
  /** What the group managed, in route order (icon + text). */
  done: { icon: string; text: string }[];
}

export interface RescueOptions {
  stage: Stage;
  world: World;
  host: HTMLElement;
  credits: RescueCredits;
  onDone(): void;
  /** Start this many seconds in (previews). */
  startAt?: number;
}

export class Rescue implements StageView {
  readonly scene: Scene;
  readonly camera: CameraSpec = { position: [0, 40, 60], target: [0, 0, 0], fov: 50, orbit: false };
  private t = 0;
  private done = false;
  private line = -1;
  private creditsShown = false;
  private shipAt: Vector3;
  private shipYaw: number;
  private raft = new Group();
  private raftFrom: Vector3;
  private raftTo: Vector3;
  private island: Vector3;
  /** The castaways (on the raft, later aboard) and the ship's crew. */
  private people: { g: Group; raft: Vector3; deck: Vector3; boarded: boolean }[] = [];
  private crew = new Group();
  private ui = {
    root: h("div", { class: "intro" }),
    sub: h("p", { class: "intro-sub" }),
    skip: h("button", { class: "intro-skip", text: "Přeskočit ▸", attrs: { type: "button" } }),
    credits: h("div", { class: "credits hidden" }),
  };

  constructor(private o: RescueOptions) {
    const w = o.world;
    this.scene = w.scene;
    const pose = w.shipPose();
    this.shipAt = pose.pos.clone();
    this.shipYaw = pose.yaw;
    const vor = w.site("vor");
    this.raftFrom = vor ? siteToWorld(vor, new Vector3(2, 0, 0)).setY(0) : this.shipLocal(new Vector3(0, 0, -28));
    // alongside the ship, on its island side (ship-local −z)
    this.raftTo = this.shipLocal(new Vector3(2.5, 0, -4.4));
    this.island = new Vector3(0, 4, 0);

    w.setRadio("done");
    w.setCinematic(true);
    const ship = w.rescueShip();
    ship.root.visible = true;
    this.buildRaft();
    this.buildCrew();
    ship.root.add(this.crew);
    this.scene.add(this.raft);

    const ui = this.ui;
    ui.skip.addEventListener("click", () => (this.creditsShown ? this.showEnd() : this.showCredits()));
    ui.root.append(h("div", { class: "intro-bar intro-bar-top" }), h("div", { class: "intro-bar intro-bar-bottom" }, ui.sub), ui.credits, ui.skip);
    o.host.append(ui.root);
    o.stage.show(this);
    this.t = o.startAt ?? 0;
    this.update(0, 0);
  }

  /** Ship-local (anchored pose, bow +x) → world. */
  private shipLocal(v: Vector3): Vector3 {
    return v.clone().applyAxisAngle(new Vector3(0, 1, 0), this.shipYaw).add(this.shipAt);
  }

  private buildRaft(): void {
    const r = this.raft;
    // floats under a deck of logs, a mast with a sail and a red flag
    for (const z of [-0.8, 0.8]) r.add(at(barrel(0.28, 2.6, PAL.blue), 0, 0.1, z));
    for (let i = 0; i < 9; i++) {
      const log = cyl(0.13, 2.4, i % 2 ? PAL.trunk : PAL.woodLight, 7);
      log.rotation.x = Math.PI / 2;
      r.add(at(log, -1.15 + i * 0.29, 0.45, 0));
    }
    for (const x of [-1.0, 1.0]) r.add(at(box(0.12, 0.08, 2.5, PAL.woodDark), x, 0.6, 0));
    r.add(at(cyl(0.05, 2.6, PAL.trunk, 6), -0.4, 1.8, 0));
    const sail = box(0.04, 1.5, 1.4, 0xf2efe2);
    r.add(at(sail, -0.36, 2.1, 0.05));
    r.add(at(box(0.03, 0.3, 0.45, PAL.red), -0.4, 3.0, 0.25));
    const members = this.o.credits.members.length ? this.o.credits.members : [{ name: "", color: PAL.orange }];
    members.slice(0, 4).forEach((m, i) => {
      const g = person({ shirt: m.color, reach: true });
      const raft = new Vector3(0.55 - (i % 2) * 0.55, 0.64, i < 2 ? -0.55 : 0.55);
      g.position.copy(raft);
      r.add(g);
      this.people.push({ g, raft, deck: new Vector3(2.2 + i * 0.75, 2.09, -1.4), boarded: false });
    });
  }

  private buildCrew(): void {
    // the ship's crew in white and orange on the deck, cheering towards the island side
    [1.0, 4.0, 5.3].forEach((x, i) => {
      const g = person({ shirt: i === 1 ? PAL.orange : PAL.white, pants: 0x1f3f66, reach: true });
      g.position.set(x, 2.09, -1.6);
      g.rotation.y = Math.PI / 2; // face −z (the island side)
      this.crew.add(g);
    });
  }

  dispose(): void {
    if (this.done) return;
    this.done = true;
    const w = this.o.world;
    const ship = w.rescueShip();
    for (const p of this.people) p.g.removeFromParent();
    ship.root.remove(this.crew);
    this.scene.remove(this.raft);
    for (const obj of [this.raft, this.crew, ...this.people.map((p) => p.g)] as Object3D[]) disposeTree(obj);
    this.ui.root.remove();
    ship.root.position.copy(this.shipAt);
    ship.root.rotation.y = this.shipYaw;
    w.setCinematic(false);
    w.setRadio("done");
    if (this.o.stage.current === this) w.start();
  }

  private finish(): void {
    if (this.done) return;
    this.dispose();
    this.o.onDone();
  }

  private showCredits(): void {
    if (this.creditsShown) return;
    this.creditsShown = true;
    this.t = Math.max(this.t, T_CREDITS);
    const c = this.o.credits;
    const ui = this.ui;
    ui.sub.classList.remove("show");
    ui.sub.textContent = "";
    const roll = h(
      "div",
      { class: "credits-roll", style: { "animation-duration": `${CREDITS_S}s` } },
      h("div", { class: "credits-big", text: "🛳️ ZACHRÁNĚNI!" }),
      h("p", { class: "credits-group", text: c.group }),
      c.time ? h("p", { class: "credits-time", text: `⏱️ Únik z ostrova za ${c.time}` }) : null,
      h("h3", { text: "Posádka" }),
      ...c.members.map((m) =>
        h("p", { class: "credits-name" }, h("span", { class: "credits-dot", style: { background: `#${m.color.toString(16).padStart(6, "0")}` } }), m.name),
      ),
      h("h3", { text: "Co jste zvládli" }),
      ...c.done.map((d) => h("p", { class: "credits-done", text: `${d.icon} ${d.text}` })),
      h("h3", { text: "Trosečníci mechaniky" }),
      h("p", { text: "Fyzikální úniková hra" }),
      h("p", { class: "credits-thanks", text: "Děkujeme za hraní! 🌴" }),
    );
    roll.addEventListener("animationend", () => this.showEnd());
    ui.credits.replaceChildren(roll);
    ui.credits.classList.remove("hidden");
  }

  private showEnd(): void {
    const ui = this.ui;
    if (ui.credits.querySelector(".credits-end")) return;
    ui.skip.remove();
    const c = this.o.credits;
    ui.credits.replaceChildren(
      h(
        "div",
        { class: "credits-end" },
        h("div", { class: "credits-big", text: "🛳️ ZACHRÁNĚNI!" }),
        h("p", { class: "credits-group", text: c.group }),
        c.time ? h("p", { class: "credits-time", text: `⏱️ Únik z ostrova za ${c.time}` }) : null,
        h("button", { class: "btn btn-primary", text: "Zpět na ostrov ▸", attrs: { type: "button" }, on: { click: () => this.finish() } }),
      ),
    );
  }

  update(dt: number, time: number): void {
    if (this.done) return;
    this.t += dt;
    const t = this.t;
    const w = this.o.world;
    const ship = w.rescueShip();
    const fwd = new Vector3(Math.cos(this.shipYaw), 0, -Math.sin(this.shipYaw));
    const side = new Vector3(0, 1, 0).cross(fwd).normalize(); // ship-local −z: towards the island

    // the raft: out of the lagoon to the ship's side, bobbing; it stays there when the ship leaves
    const k = ss(0, T_BOARD, t);
    const raftPos = this.raftFrom.clone().lerp(this.raftTo, k);
    const dir = this.raftTo.clone().sub(this.raftFrom).setY(0).normalize();
    raftPos.y = 0.05 * Math.sin(time * 2.3) - 0.05;
    this.raft.position.copy(raftPos);
    this.raft.rotation.set(0.04 * Math.sin(time * 1.7), Math.atan2(-dir.z, dir.x), 0.05 * Math.sin(time * 1.3));

    // the ship: anchored, then sails off, slowly speeding up
    const s = t > T_SAIL ? 0.6 * (t - T_SAIL) ** 2 : 0;
    ship.root.position.copy(this.shipAt).addScaledVector(fwd, s);
    ship.root.position.y = 0.06 * Math.sin(time * 0.9);
    ship.root.rotation.y = this.shipYaw;

    // the castaways: cheer on the raft, then one by one jump aboard (onto the deck, ship-local)
    this.people.forEach((p, i) => {
      const a = T_BOARD + 0.6 + i * 0.7;
      const u = ss(a, a + 1.1, t);
      if (u >= 1 && !p.boarded) {
        p.boarded = true;
        ship.root.add(p.g);
        p.g.position.copy(p.deck);
        p.g.rotation.y = Math.PI / 2;
      }
      if (p.boarded) {
        p.g.position.y = p.deck.y + Math.max(0, Math.sin(time * 6 + i)) * 0.18;
        return;
      }
      if (u <= 0) {
        p.g.position.copy(p.raft);
        p.g.position.y = p.raft.y + Math.max(0, Math.sin(time * 6 + i * 1.7)) * 0.2;
        return;
      }
      // the jump: from the raft (raft-local → world) to the deck (ship-local → world), over an arc
      const from = this.raft.localToWorld(p.raft.clone());
      const to = this.shipLocal(p.deck);
      const pos = from.lerp(to, u);
      pos.y += Math.sin(Math.PI * u) * 1.4;
      p.g.position.copy(this.raft.worldToLocal(pos));
    });
    // the crew jumps for joy
    this.crew.children.forEach((c, i) => (c.position.y = 2.09 + Math.max(0, Math.sin(time * 5 + i * 2)) * 0.2));

    // camera
    let cam: Vector3;
    let look: Vector3;
    const sp = ship.root.position;
    if (t < T_SIDE) {
      // behind and a little to the side of the raft, above the sail: the castaways and the ship ahead
      const n = new Vector3(-dir.z, 0, dir.x);
      cam = raftPos.clone().addScaledVector(dir, -6.5).addScaledVector(n, 2.5).add(new Vector3(0, 4.6, 0));
      look = raftPos.clone().addScaledVector(dir, 10).add(new Vector3(0, 0.6, 0));
    } else if (t < T_BOARD) {
      // alongside the raft over the shallows
      const kk = ss(T_SIDE, T_BOARD, t);
      const n = new Vector3(-dir.z, 0, dir.x);
      cam = raftPos.clone().addScaledVector(n, 8 - 2 * kk).addScaledVector(dir, 3 - 6 * kk).add(new Vector3(0, 2.2 + 2 * kk, 0));
      look = raftPos.clone().lerp(this.raftTo, 0.5).add(new Vector3(0, 1.5 + kk, 0));
    } else if (t < T_SAIL) {
      // the boarding: from the island side, a little above the deck
      const kk = ss(T_BOARD, T_SAIL, t);
      cam = this.shipLocal(new Vector3(9 - 2 * kk, 5, -13 + kk));
      look = this.shipLocal(new Vector3(2.8, 1.8, -2.2));
    } else if (t < T_STERN) {
      // wide shot: the ship leaves, the empty raft stays behind
      const kk = ss(T_SAIL, T_STERN, t);
      cam = this.shipLocal(new Vector3(-6, 6 + 5 * kk, -22 - 4 * kk));
      look = sp.clone().add(new Vector3(0, 2, 0));
    } else {
      // from the stern over the wake back to the island
      const kk = ss(T_STERN, T_STERN + 14, t);
      cam = sp.clone().addScaledVector(fwd, -11 - 6 * kk).addScaledVector(side, 3).add(new Vector3(0, 6 + 3 * kk, 0));
      look = this.island.clone().lerp(sp, 0.35 - 0.2 * kk);
    }
    const c = this.o.stage.camera;
    c.position.copy(cam);
    c.lookAt(look);
    this.o.stage.controls.target.copy(look);
    w.scenery(time, look, c.position.clone());

    // subtitles, then the credits
    if (!this.creditsShown) {
      const li = LINES.findIndex(([a, b]) => t >= a && t < b);
      if (li !== this.line) {
        this.line = li;
        const sub = this.ui.sub;
        sub.classList.remove("show");
        sub.classList.toggle("intro-sub-ship", li === 2);
        if (li >= 0) {
          sub.textContent = LINES[li][2];
          void sub.offsetWidth;
          sub.classList.add("show");
        }
      }
      if (t >= T_CREDITS) this.showCredits();
    }
  }
}
