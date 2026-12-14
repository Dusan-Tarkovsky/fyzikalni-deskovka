import "./styles.css";
import type { LecturerInfo } from "../shared/protocol";
import { isStationId, stationDef } from "../shared/stations";
import { api } from "./net";
import { Island } from "./render/island";
import { Stage } from "./render/stage";
import { STATION_CLIENTS } from "./stations";
import { LocalBackend } from "./stations/local";
import { StationScreen } from "./stations/screen";
import { navigate, normalizeCode, routeStations, storage } from "./ui/common";
import { h } from "./ui/dom";
import { landing } from "./ui/landing";
import { lecturerPage } from "./ui/lecturer";
import { StudentScreen } from "./ui/student";
import { TeacherScreen } from "./ui/teacher";

const stage = new Stage(document.getElementById("stage")!);
const ui = document.getElementById("ui")!;

let me: LecturerInfo | null = null;
let current: { dispose(): void } | null = null;

function mount(el: HTMLElement, disposable?: { dispose(): void }): void {
  current?.dispose();
  current = disposable ?? null;
  ui.replaceChildren(el);
}

/** Decorative island behind the start and lecturer pages. */
function backdrop(): { dispose(): void } {
  const island = new Island(stage.canvas, () => stage.camera, () => undefined);
  island.setRoute(routeStations({ station3: "barely" }));
  stage.show(island);
  stage.controls.autoRotate = true;
  stage.controls.autoRotateSpeed = 0.35;
  stage.controls.enabled = false;
  return {
    dispose() {
      // A newer page may already show its own view; only clear the stage if it still shows this island.
      if (stage.current === island) {
        stage.controls.autoRotate = false;
        stage.show(null);
      }
      island.dispose();
    },
  };
}

/** Offline preview of one station: /?nahled=<id>&v=<0..3>&cas=<sec>. */
function preview(id: string, variant: number, limitSec: number): void {
  if (!isStationId(id)) {
    mount(h("div", { class: "center" }, h("div", { class: "card", text: `Neznámé stanoviště: ${id}` })));
    return;
  }
  const def = stationDef(id);
  const v = Math.min(def.variants.length - 1, Math.max(0, variant | 0));
  const screen = new StationScreen({
    stage,
    client: STATION_CLIENTS[id],
    variantIndex: v,
    backend: new LocalBackend(def, def.variants[v], limitSec * 1000),
    subtitle: "Náhled (offline, nic se neukládá)",
    onBack: () => navigate("/lektor"),
  });
  mount(screen.el, screen);
}

function route(): void {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const q = new URLSearchParams(location.search);
  document.body.className = "";
  const nahled = q.get("nahled");
  if (nahled) return preview(nahled, Number(q.get("v") ?? 0), Number(q.get("cas") ?? 0));

  let m = /^\/hra\/([A-Za-z0-9]{4,8})$/.exec(path);
  if (m) {
    const code = normalizeCode(m[1]);
    const name = storage.name();
    if (!name) return navigate(`/?kod=${code}`);
    current?.dispose();
    current = null;
    const s = new StudentScreen(stage, code, name);
    return mount(s.el, s);
  }
  m = /^\/ucitel\/([A-Za-z0-9]{4,8})$/.exec(path);
  if (m) {
    document.body.classList.add("scroll");
    current?.dispose();
    current = null;
    const t = new TeacherScreen(normalizeCode(m[1]));
    return mount(t.el, t);
  }
  if (path === "/lektor") {
    document.body.classList.add("scroll");
    const bd = backdrop();
    return mount(
      lecturerPage(me, (who) => {
        me = who;
        route();
      }),
      bd,
    );
  }
  const bd = backdrop();
  mount(landing({ code: normalizeCode(q.get("kod") ?? ""), me, message: q.get("zprava") ?? undefined }), bd);
}

window.addEventListener("popstate", route);
// In-app links navigate without reloading.
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest?.("a");
  if (e.defaultPrevented || !a || a.target || a.hasAttribute("download") || a.getAttribute("href")?.startsWith("#") || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.preventDefault();
  navigate(url.pathname + url.search);
});

void api<LecturerInfo>("/api/auth/me")
  .then((x) => (me = x))
  .catch(() => (me = null))
  .finally(route);
