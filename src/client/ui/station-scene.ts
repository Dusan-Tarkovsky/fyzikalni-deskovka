// A short scene (about 8 s, can be skipped) after the group solves a station. The station stays as it is; just past
// the spot where the thing was freed, the item they won appears in its real size and plays its story (the supplies
// come out of the crate, the radio's LED dies, the battery glows in the emergency crate; the barrel stands safe on
// the rock; at the shelter it starts to rain) while two castaways cheer. Ends with the "new item" badge and flies back
// behind the player.
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3, type Scene } from "three";
import { stationItem } from "../../shared/journal";
import type { StationId } from "../../shared/stations/types";
import { itemModel, type ItemModel } from "../render/items";
import { PAL, barrel, disposeTree, person } from "../render/kit";
import type { CameraSpec, Stage, StageView } from "../render/stage";
import { siteToWorld, type World } from "../render/world";
import { h } from "./dom";

const T_ITEM = 0.7; // the item drops in
const T_BADGE = 5.6;
const T_END = 8.2;

interface SceneDef {
  lines: [string, string];
  /** Site-local spot just past where the thing was freed. */
  at: [number, number];
  /** What appears: the inventory item's model (scaled to real size), a plain barrel, or rain over the station. */
  show: { item: number } | "barrel" | "rain";
  /** Camera distance from the spot. */
  dist: number;
}

const SHELTER: SceneDef = {
  lines: ["Přístřešek stojí!", "Začalo pršet – ale zásoby a vysílačka zůstanou v suchu."],
  at: [0, 0],
  show: "rain",
  dist: 6.5,
};

const SCENES: Partial<Record<StationId, SceneDef>> = {
  // the station's crate (0.75 m) slides out from under the lever to z = 2.3: the supplies crate takes its place
  paka: {
    lines: ["Páka zvedla těžký náklad – zásoby jsou venku z vraku!", "Jídlo, lékárnička i nářadí. Teď se dá přežít."],
    at: [0, 2.3],
    show: { item: 0.7 },
    dist: 4.4,
  },
  // the radio is pulled out from under the sheet to (1.6, 1.3); 0.42 m wide like in the station
  hydraulika: {
    lines: ["Zvedák nadzvedl trosky a pod nimi… vysílačka!", "Jenže baterie je mrtvá. Bez nové baterie nikoho nezavoláme."],
    at: [1.6, 1.3],
    show: { item: 0.47 },
    dist: 3.4,
  },
  // up on the rock, the safe place above the tide; the station's barrel at the foot of the ramp disappears
  barely: {
    lines: ["Barel s pitnou vodou je nahoře na skále.", "Tady na něj příliv nedosáhne."],
    at: [2.2, 0.9],
    show: "barrel",
    dist: 5.5,
  },
  pristresek: SHELTER,
  stavba: SHELTER,
  // on the rim of the ravine by the pullers; the real crate is 1.4 m wide
  // the station's crate in the ravine (x = 0) disappears
  kladky: {
    lines: ["Bedna je venku z rokle! Kladky to zvládly.", "Uvnitř jsou lana, popruhy… a náhradní baterie!"],
    at: [4.5, 2.2],
    show: { item: 1.27 },
    dist: 6.5,
  },
};

/** Stations that have a scene (the raft has the rescue finale instead). */
export const hasStationScene = (id: StationId) => id in SCENES;

const ss = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export interface StationSceneOptions {
  stage: Stage;
  world: World;
  host: HTMLElement;
  station: StationId;
  /** Shirt colours of the group's castaways (two figures are shown). */
  colors: number[];
  onDone(): void;
  startAt?: number;
}

export class StationScene implements StageView {
  readonly scene: Scene;
  readonly camera: CameraSpec = { position: [0, 30, 30], target: [0, 0, 0], fov: 50, orbit: false };
  private t = 0;
  private done = false;
  private line = -1;
  private badgeShown = false;
  private def: SceneDef;
  private props = new Group();
  /** The item (or the barrel), in site orientation at the spot. */
  private holder = new Group();
  private model: ItemModel | null = null;
  private drops: Mesh[] = [];
  private people: Group[] = [];
  private unhide: () => void = () => undefined;
  private anchor: Vector3;
  private look: Vector3;
  private camFar: Vector3;
  private camNear: Vector3;
  private ui = {
    root: h("div", { class: "intro" }),
    sub: h("p", { class: "intro-sub" }),
    badge: h("div", { class: "fly-badge" }),
    skip: h("button", { class: "intro-skip", text: "Přeskočit ▸", attrs: { type: "button" } }),
  };

  constructor(private o: StationSceneOptions) {
    const w = o.world;
    this.scene = w.scene;
    this.def = SCENES[o.station] ?? SHELTER;
    const d = this.def;
    // the station stays visible (its name sign does not), only the walking people are hidden
    w.setCinematic(true, true);
    // the station's own crate / radio / barrel gives way to the item (no two of them)
    this.unhide = w.hideStoryItems(o.station);
    const site = w.site(o.station);
    const yaw = site?.yaw ?? 0;
    const local = (x: number, z: number) => (site ? siteToWorld(site, new Vector3(d.at[0] + x, 0, d.at[1] + z)) : new Vector3(x, 0, z));
    const surface = (p: Vector3) => p.setY(w.surfaceAt(o.station, p.x, p.z));
    // the rain falls over the whole shelter: its spot is on the ground, not on the roof
    this.anchor = d.show === "rain" ? local(0, 0).setY(w.terrain.ground(local(0, 0).x, local(0, 0).z)) : surface(local(0, 0));
    const size = d.dist / 4;
    // the item low in the picture, the cheering castaways (1.7 m) whole above it
    this.look = this.anchor.clone().add(new Vector3(0, d.show === "rain" ? 1.2 : 0.75, 0));
    // the camera comes from the station's usual side (site-local +z), from wide to close
    this.camFar = local(0.5 * d.dist, 1.9 * d.dist).setY(this.anchor.y + 1.3 * d.dist);
    this.camNear = local(0.3 * d.dist, d.dist).setY(this.anchor.y + 0.5 * d.dist + 0.6);

    this.props.position.copy(this.anchor);
    this.props.rotation.y = yaw;
    this.holder.visible = false;
    this.props.add(this.holder);
    if (d.show === "barrel") {
      this.holder.add(barrel(0.3, 0.85, 0x2659bf, true));
      this.holder.children[0].position.y = 0.425;
    } else if (d.show === "rain") {
      this.makeRain();
    } else {
      this.model = itemModel(o.station);
      // the models animate their own scale and turn (they face the viewer from +z like in the popup)
      this.holder.scale.setScalar(d.show.item);
      this.holder.add(this.model.root);
    }
    // two castaways a little behind the spot, cheering towards it
    if (d.show !== "rain") {
      const side = 0.8 + 0.5 * size;
      const back = -1.1 - 0.3 * size;
      const colors = [o.colors[0] ?? PAL.orange, o.colors[1] ?? 0x3d7fd6];
      colors.forEach((c, i) => {
        const x = i ? side : -side;
        const p = person({ shirt: c, reach: true });
        const wp = surface(local(x, back));
        p.position.set(x, wp.y - this.anchor.y, back);
        p.rotation.y = Math.atan2(back, -x); // face the item (person faces +x)
        p.userData.y = p.position.y;
        this.people.push(p);
        this.props.add(p);
      });
    }
    this.scene.add(this.props);

    const ui = this.ui;
    ui.skip.addEventListener("click", () => this.finish());
    ui.root.append(h("div", { class: "intro-bar intro-bar-top" }), h("div", { class: "intro-bar intro-bar-bottom" }, ui.sub), ui.badge, ui.skip);
    o.host.append(ui.root);
    o.stage.show(this);
    this.t = o.startAt ?? 0;
    this.update(0, 0);
  }

  private makeRain(): void {
    const geo = new BoxGeometry(0.025, 0.32, 0.025);
    const m = new MeshBasicMaterial({ color: 0x8fc1ff, transparent: true, opacity: 0.75, depthWrite: false });
    for (let i = 0; i < 220; i++) {
      const d = new Mesh(geo, m);
      d.position.set((Math.random() - 0.5) * 9, Math.random() * 7, (Math.random() - 0.5) * 7);
      this.drops.push(d);
      this.props.add(d);
    }
  }

  dispose(): void {
    if (this.done) return;
    this.done = true;
    this.scene.remove(this.props);
    disposeTree(this.props);
    this.ui.root.remove();
    this.unhide();
    const w = this.o.world;
    w.setCinematic(false);
    if (this.o.stage.current === this) w.start(1.4);
  }

  private finish(): void {
    if (this.done) return;
    this.dispose();
    this.o.onDone();
  }

  update(dt: number, time: number): void {
    if (this.done) return;
    this.t += dt;
    const t = this.t;
    if (t >= T_END) return this.finish();

    // the item and its story
    const ti = t - T_ITEM;
    this.holder.visible = ti >= 0 && this.def.show !== "rain";
    if (ti >= 0) this.model?.anim(ti);
    if (this.def.show === "barrel" && ti >= 0) {
      // lands with a bounce, then stands
      const k = Math.min(1, ti / 0.6);
      this.holder.position.y = (1 - k) * 1.2 + Math.abs(Math.sin(k * Math.PI)) * 0.15 * (1 - k);
      this.holder.rotation.z = 0.08 * Math.sin(ti * 9) * Math.max(0, 1 - ti);
    }
    // the rain gets heavier
    const rain = ss(0.3, 2.5, t);
    this.drops.forEach((d, i) => {
      d.visible = i < rain * this.drops.length;
      d.position.y -= dt * 9;
      if (d.position.y < 0) d.position.y += 7;
    });
    // the castaways cheer once the item is there
    this.people.forEach((p, i) => {
      const jump = ti > 0.6 ? Math.max(0, Math.sin(time * 6 + i * 1.9)) * 0.25 : 0;
      p.position.y = (p.userData.y as number) + jump;
    });

    // camera: from wide to close, drifting a little around the spot
    const k = ss(0, T_BADGE, t);
    const off = this.camFar.clone().lerp(this.camNear, k).sub(this.anchor).applyAxisAngle(new Vector3(0, 1, 0), 0.2 - 0.05 * t);
    const camPos = this.anchor.clone().add(off);
    const c = this.o.stage.camera;
    c.position.copy(camPos);
    c.lookAt(this.look);
    this.o.stage.controls.target.copy(this.look);
    this.o.world.scenery(time, this.look, camPos.clone());

    // subtitles and the "new item" badge
    const li: number = t < 0.3 ? -1 : t < 3.4 ? 0 : 1;
    if (li !== this.line) {
      this.line = li;
      const sub = this.ui.sub;
      sub.classList.remove("show");
      if (li >= 0) {
        sub.textContent = this.def.lines[li];
        void sub.offsetWidth;
        sub.classList.add("show");
      }
    }
    if (t >= T_BADGE && !this.badgeShown) {
      this.badgeShown = true;
      const it = stationItem(this.o.station);
      const b = this.ui.badge;
      b.replaceChildren(
        h("span", { class: "fly-icon", text: it.icon }),
        h("span", { class: "fly-text" }, h("small", { text: "Nový předmět v inventáři!" }), h("b", { text: it.name })),
      );
      void b.offsetWidth;
      b.classList.add("show");
    }
  }
}
