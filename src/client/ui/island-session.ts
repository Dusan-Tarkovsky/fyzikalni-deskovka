// A group's island: the world with every station of the route standing on its site, the walking player, the
// "E – open station" prompt, and the open station's panel. Used by the networked student game and the offline
// preview (same code, different StationBackend).
import type { Level } from "../../shared/room";
import type { StationId } from "../../shared/stations/types";
import type { Stage } from "../render/stage";
import { World, type Peer, type SiteState } from "../render/world";
import { STATION_CLIENTS } from "../stations";
import { StationHost, type StationBackend } from "../stations/host";
import type { RouteStation } from "./common";
import { h, setChildren } from "./dom";

export interface IslandSessionOptions {
  stage: Stage;
  route: RouteStation[];
  /** The player's own task set and its difficulty. */
  variantIndex: number;
  level?: Level;
  backendFor(id: StationId): StationBackend;
  subtitle: string;
  player: { name: string; color: number };
  /** Why the station cannot be opened (locked by the route, game not started…), or null. */
  canOpen(id: StationId): string | null;
  /** Opened / closed a station (null). */
  onAt?(id: StationId | null): void;
  onMove?(x: number, z: number, r: number): void;
}

export class IslandSession {
  readonly el = h("div", { class: "island-ui" });
  readonly world: World;
  private hosts = new Map<StationId, StationHost>();
  private prompt = h("div", { class: "prompt hidden" });
  private help = h(
    "div",
    { class: "walk-help" },
    h("b", { text: "WASD / šipky" }),
    " nebo ",
    h("b", { text: "klik" }),
    " chůze · ",
    h("b", { text: "Shift" }),
    " běh · ",
    h("b", { text: "myš" }),
    " otáčení kamery · ",
    h("b", { text: "E" }),
    " stanoviště",
  );
  private open: StationHost | null = null;

  constructor(private o: IslandSessionOptions) {
    this.world = new World(o.stage, o.route, {
      player: o.player,
      onNear: () => this.renderPrompt(),
      onEnter: (id) => this.openStation(id),
      onMove: o.onMove,
    });
    for (const st of o.route) {
      const host = new StationHost({
        stage: o.stage,
        world: this.world,
        client: STATION_CLIENTS[st.id],
        variantIndex: o.variantIndex,
        level: o.level,
        backend: o.backendFor(st.id),
        subtitle: o.subtitle,
        onBack: () => this.closeStation(),
      });
      this.hosts.set(st.id, host);
    }
    this.el.append(this.prompt, this.help);
    window.addEventListener("keydown", this.onEsc);
    this.world.start();
    this.renderPrompt();
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onEsc);
    for (const host of this.hosts.values()) host.dispose();
    if (this.o.stage.current === this.world) this.o.stage.show(null);
    this.world.dispose();
    this.el.remove();
  }

  get openStationId(): StationId | null {
    return this.open?.id ?? null;
  }

  private onEsc = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.open) this.closeStation();
  };

  openStation(id: StationId): void {
    if (this.open) return;
    const why = this.o.canOpen(id);
    if (why) {
      this.renderPrompt(why);
      return;
    }
    const host = this.hosts.get(id);
    if (!host) return;
    this.open = host;
    host.open();
    this.el.append(host.el);
    this.el.classList.add("station-open");
    this.o.onAt?.(id);
  }

  closeStation(): void {
    if (!this.open) return;
    this.open.close();
    this.open = null;
    this.el.classList.remove("station-open");
    this.o.onAt?.(null);
    this.renderPrompt();
  }

  setStates(states: Map<StationId, SiteState>): void {
    this.world.setStates(states);
    this.renderPrompt();
  }

  setPeers(peers: Peer[]): void {
    this.world.setPeers(peers);
  }

  private renderPrompt(reason?: string): void {
    const id = this.world.nearStation;
    if (!id || this.open) {
      this.prompt.classList.add("hidden");
      return;
    }
    const st = this.o.route.find((r) => r.id === id)!;
    const why = reason ?? this.o.canOpen(id);
    this.prompt.classList.remove("hidden");
    setChildren(
      this.prompt,
      h("span", { class: "prompt-title", text: `${st.number}. ${st.title}` }),
      why
        ? h("span", { class: "prompt-lock", text: `🔒 ${why}` })
        : h("button", { class: "btn btn-primary", attrs: { type: "button" }, on: { click: () => this.openStation(id) } }, h("kbd", { text: "E" }), " Pracovat na stanovišti"),
    );
  }
}
