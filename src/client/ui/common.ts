// Shared UI bits: toasts, local storage of identities, navigation, station titles on the route.
import { routeOf, type RoomSettings } from "../../shared/room";
import { stationDef } from "../../shared/stations";
import type { StationId } from "../../shared/stations/types";
import { h } from "./dom";

let toastHost: HTMLElement | null = null;

export function toast(text: string, tone: "info" | "ok" | "warn" | "bad" = "info", ms = 3500): void {
  if (!toastHost) {
    toastHost = h("div", { class: "toasts" });
    document.body.append(toastHost);
  }
  const t = h("div", { class: `toast toast-${tone}`, text });
  toastHost.append(t);
  setTimeout(() => t.classList.add("out"), ms);
  setTimeout(() => t.remove(), ms + 400);
}

function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const storage = {
  /** Per-browser student identity (lets a student reconnect as the same player). */
  token(): string {
    let t = localStorage.getItem("tm.token");
    if (!t || !/^[A-Za-z0-9_-]{16,64}$/.test(t)) {
      t = randomToken();
      localStorage.setItem("tm.token", t);
    }
    return t;
  },
  name: () => localStorage.getItem("tm.name") ?? "",
  setName: (n: string) => localStorage.setItem("tm.name", n),
  host: (code: string) => localStorage.getItem(`tm.host.${code}`) ?? undefined,
  setHost: (code: string, token: string) => localStorage.setItem(`tm.host.${code}`, token),
};

export function navigate(path: string): void {
  history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export interface RouteStation {
  id: StationId;
  number: number;
  title: string;
}

export function routeStations(s: Pick<RoomSettings, "station3">): RouteStation[] {
  return routeOf(s).map((id) => {
    const d = stationDef(id);
    return { id, number: d.number, title: d.title };
  });
}

export const PHASE_TEXT: Record<string, string> = {
  lobby: "Čeká se na start",
  running: "Hra běží",
  paused: "Pozastaveno",
  ended: "Ukončeno",
};

/** Colours for group members on the island. */
export const MEMBER_COLORS = [0xf08a24, 0x3d7fd6, 0xd84a3a, 0x8f45ad];

export async function copyLink(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast("Odkaz zkopírován.", "ok");
  } catch {
    prompt("Zkopírujte odkaz:", text);
  }
}

export function normalizeCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
