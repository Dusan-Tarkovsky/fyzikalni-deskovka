// One WebGL renderer for the whole app. A "view" (the island or a station) owns a scene and a camera spec;
// the stage renders the active view, runs its update, and gives it orbit controls.
import { ACESFilmicToneMapping, PCFSoftShadowMap, PerspectiveCamera, SRGBColorSpace, Vector3, WebGLRenderer, type Scene } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export interface CameraSpec {
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
  /** Allow the user to orbit/zoom (default true). */
  orbit?: boolean;
  minDistance?: number;
  maxDistance?: number;
  /** Lowest the camera may go, as the max polar angle in radians (default just above the horizon). */
  maxPolarAngle?: number;
  /** Allow panning (default false: keeps students from losing the scene). */
  pan?: boolean;
}

export interface StageView {
  scene: Scene;
  camera: CameraSpec;
  update(dt: number, time: number): void;
}

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(45, 1, 0.05, 400);
  readonly controls: OrbitControls;
  private view: StageView | null = null;
  private last = performance.now();
  private time = 0;
  /** Smooth camera move in progress. */
  private fly: { fromPos: Vector3; fromTarget: Vector3; toPos: Vector3; toTarget: Vector3; t: number; dur: number } | null = null;

  constructor(readonly container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    const r = this.renderer;
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFSoftShadowMap;
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    r.domElement.className = "stage-canvas";
    container.appendChild(r.domElement);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    r.setAnimationLoop(() => this.frame());
  }

  /** The view being rendered (null = none). */
  get current(): StageView | null {
    return this.view;
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  show(view: StageView | null, opts: { fly?: boolean } = {}): void {
    this.view = view;
    this.controls.autoRotate = false;
    this.container.classList.toggle("stage-empty", !view);
    if (!view) return;
    const c = view.camera;
    this.camera.fov = c.fov ?? 45;
    this.camera.updateProjectionMatrix();
    const ctl = this.controls;
    ctl.enabled = c.orbit !== false;
    ctl.enablePan = !!c.pan;
    const toPos = new Vector3(...c.position);
    const toTarget = new Vector3(...c.target);
    const dist = toPos.distanceTo(toTarget);
    ctl.minDistance = c.minDistance ?? dist * 0.5;
    ctl.maxDistance = c.maxDistance ?? dist * 1.8;
    ctl.maxPolarAngle = c.maxPolarAngle ?? Math.PI * 0.47;
    if (opts.fly) {
      this.fly = { fromPos: this.camera.position.clone(), fromTarget: ctl.target.clone(), toPos, toTarget, t: 0, dur: 1.1 };
    } else {
      this.fly = null;
      this.camera.position.copy(toPos);
      ctl.target.copy(toTarget);
      ctl.update();
    }
  }

  /** Smoothly move the camera (e.g. the island focusing a station). */
  flyTo(position: Vector3, target: Vector3, dur = 1.1): void {
    this.fly = { fromPos: this.camera.position.clone(), fromTarget: this.controls.target.clone(), toPos: position, toTarget: target, t: 0, dur };
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    const v = this.view;
    if (!v) return;
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const s = f.t * f.t * (3 - 2 * f.t);
      this.camera.position.lerpVectors(f.fromPos, f.toPos, s);
      this.controls.target.lerpVectors(f.fromTarget, f.toTarget, s);
      if (f.t >= 1) this.fly = null;
    }
    this.controls.update();
    v.update(dt, this.time);
    this.renderer.render(v.scene, this.camera);
  }
}
