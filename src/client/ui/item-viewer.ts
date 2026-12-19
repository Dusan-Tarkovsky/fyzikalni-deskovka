// Item popup ("NOVÝ PŘEDMĚT!"): the item turns on a glowing stand and plays its little show, a few short tags under it
// and a big button that writes it into the journal. Also renders the still pictures of the items for the inventory.
// Uses its own small WebGL renderer, so the island keeps rendering behind the popup.
import { AmbientLight, DirectionalLight, Group, HemisphereLight, Mesh, PerspectiveCamera, Scene, SRGBColorSpace, TorusGeometry, WebGLRenderer } from "three";
import type { JournalItem } from "../../shared/journal";
import { itemModel, type ItemModel } from "../render/items";
import { at, cyl, disposeTree, mat } from "../render/kit";
import { h } from "./dom";

interface Rig {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  stand: Group;
}

let rig: Rig | null = null;
/** The model the open popup shows (hidden while a still picture is rendered). */
let shown: ItemModel | null = null;

function getRig(): Rig {
  if (rig) return rig;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  scene.add(new HemisphereLight(0xf2f8ff, 0xb59a6a, 1.6));
  scene.add(new AmbientLight(0xffffff, 0.35));
  const sun = new DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(-2, 4, 3);
  scene.add(sun);
  // the stand: a round plinth with a golden ring
  const stand = new Group();
  stand.add(at(cyl(1.2, 0.18, 0x2d5d8c, 32), 0, -0.09, 0));
  stand.add(at(cyl(1.05, 0.02, 0x3f7fb8, 32), 0, 0.005, 0));
  const ring = new Mesh(new TorusGeometry(1.2, 0.035, 6, 48), mat(0xffd24a, { emissive: 0xffb300, emissiveIntensity: 0.8 }));
  ring.rotation.x = Math.PI / 2;
  stand.add(ring);
  scene.add(stand);
  const camera = new PerspectiveCamera(34, 1, 0.1, 50);
  rig = { renderer, scene, camera, stand };
  return rig;
}

function aim(camera: PerspectiveCamera, angle: number, dist = 4.2): void {
  camera.position.set(Math.sin(angle) * dist, dist * 0.55, Math.cos(angle) * dist);
  camera.lookAt(0, 0.55, 0);
}

const thumbs = new Map<string, string>();

/** A still picture of the item (PNG data URL), rendered once and cached. */
export function itemThumb(id: string): string {
  const cached = thumbs.get(id);
  if (cached) return cached;
  const { renderer, scene, camera, stand } = getRig();
  const model = itemModel(id);
  stand.visible = false;
  model.anim(4.2);
  scene.add(model.root);
  if (shown) shown.root.visible = false;
  renderer.setSize(192, 192, false);
  camera.aspect = 1;
  camera.updateProjectionMatrix();
  aim(camera, 0.45, 3.3);
  renderer.render(scene, camera);
  stand.visible = true;
  const url = renderer.domElement.toDataURL("image/png");
  scene.remove(model.root);
  disposeTree(model.root);
  if (shown) shown.root.visible = true;
  thumbs.set(id, url);
  return url;
}

export interface ItemPopupOptions {
  item: JournalItem;
  /** Not yet written into the journal: "new item" look and the write button. */
  isNew: boolean;
  /** Text of the button of a new item. */
  actionLabel: string;
  /** Written into the journal; `from` is where the picture flies from. */
  onLog(from: DOMRect): void;
  onClose(): void;
}

export class ItemPopup {
  readonly el: HTMLElement;
  private model: ItemModel;
  private raf = 0;
  private start = performance.now();
  private canvasHost = h("div", { class: "iv-stage" });
  private size = { w: 360, h: 280 };

  constructor(private o: ItemPopupOptions) {
    const { item, isNew } = o;
    this.model = itemModel(item.id);
    const r = getRig();
    r.scene.add(this.model.root);
    shown = this.model;
    this.canvasHost.append(r.renderer.domElement);
    const action = isNew
      ? h("button", { class: "iv-btn iv-btn-go", attrs: { type: "button" }, on: { click: () => this.log() } }, o.actionLabel)
      : h("button", { class: "iv-btn", attrs: { type: "button" }, on: { click: () => this.close() } }, "👍 Super");
    this.el = h(
      "div",
      { class: "iv", on: { click: (e) => e.target === this.el && !isNew && this.close() } },
      h(
        "div",
        { class: `iv-card${isNew ? " iv-new" : ""}` },
        h("div", { class: "iv-rays" }),
        h("div", { class: "iv-banner", text: isNew ? "NOVÝ PŘEDMĚT!" : "INVENTÁŘ" }),
        h("h2", { class: "iv-name", text: item.name }),
        this.canvasHost,
        h("div", { class: "iv-tags" }, ...item.tags.map((t, i) => h("span", { class: "iv-tag", text: t, style: { "animation-delay": `${0.9 + i * 0.25}s` } }))),
        action,
        isNew ? null : h("button", { class: "iv-x", text: "✕", attrs: { type: "button", title: "Zavřít" }, on: { click: () => this.close() } }),
      ),
    );
    window.addEventListener("keydown", this.onKey);
    this.raf = requestAnimationFrame(this.frame);
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !this.o.isNew) this.close();
    else if ((e.key === "Enter" || e.key === " ") && this.o.isNew) {
      e.preventDefault();
      this.log();
    }
  };

  private frame = () => {
    const t = (performance.now() - this.start) / 1000;
    const { renderer, scene, camera } = getRig();
    const w = this.canvasHost.clientWidth || this.size.w;
    const hh = this.canvasHost.clientHeight || this.size.h;
    renderer.setSize(w, hh, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / hh;
    camera.updateProjectionMatrix();
    aim(camera, 0.45 + 0.35 * Math.sin(t * 0.4), 3.7);
    this.model.anim(t);
    renderer.render(scene, camera);
    this.raf = requestAnimationFrame(this.frame);
  };

  private log(): void {
    const from = this.canvasHost.getBoundingClientRect();
    this.o.onLog(from);
    this.close();
  }

  close(): void {
    if (!this.raf) return;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    window.removeEventListener("keydown", this.onKey);
    const r = getRig();
    r.scene.remove(this.model.root);
    disposeTree(this.model.root);
    if (shown === this.model) shown = null;
    this.el.remove();
    this.o.onClose();
  }
}
