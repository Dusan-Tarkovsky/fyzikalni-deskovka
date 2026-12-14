import "./styles.css";
import type { LecturerInfo } from "../shared/protocol";
import { STATION3_OPTIONS } from "../shared/room";
import { isStationId, stationDef } from "../shared/stations";
import type { StationId } from "../shared/stations/types";
import { api } from "./net";
import { Stage } from "./render/stage";
import { LocalBackend } from "./stations/local";
import { backdrop } from "./ui/backdrop";
import { MEMBER_COLORS, navigate, normalizeCode, routeStations, storage } from "./ui/common";
import { h } from "./ui/dom";
import { IslandSession } from "./ui/island-session";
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

/**
 * Offline island (/?nahled=<id>&v=<0..3>&cas=<sec>): walk around, every station runs locally; the given station
 * opens right away. Nothing is saved.
 */
function preview(id: string, variant: number, limitSec: number): void {
  if (!isStationId(id)) {
    mount(h("div", { class: "center" }, h("div", { class: "card", text: `Neznámé stanoviště: ${id}` })));
    return;
  }
  const v = Math.min(3, Math.max(0, variant | 0));
  const station3 = (STATION3_OPTIONS as readonly StationId[]).includes(id) ? (id as (typeof STATION3_OPTIONS)[number]) : "barely";
  current?.dispose();
  current = null;
  const session = new IslandSession({
    stage,
    route: routeStations({ station3 }),
    variantIndex: v,
    backendFor: (sid) => new LocalBackend(stationDef(sid), stationDef(sid).variants[v], limitSec * 1000),
    subtitle: `Náhled · zadání ${v + 1} (offline, nic se neukládá)`,
    player: { name: "Náhled", color: MEMBER_COLORS[0] },
    canOpen: () => null,
  });
  session.setStates(new Map(routeStations({ station3 }).map((r) => [r.id, "open"])));
  mount(session.el, session);
  session.openStation(id);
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
    const bd = backdrop(stage);
    return mount(
      lecturerPage(me, (who) => {
        me = who;
        route();
      }),
      bd,
    );
  }
  const bd = backdrop(stage);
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
