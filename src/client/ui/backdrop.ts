// Decorative island behind the start, lecturer and group-picker pages: the stations stand idle, the camera circles.
import { stationDef } from "../../shared/stations";
import type { Stage } from "../render/stage";
import { World } from "../render/world";
import { STATION_CLIENTS } from "../stations";
import { StationHost } from "../stations/host";
import { LocalBackend } from "../stations/local";
import { DEFAULT_ROUTE } from "../../shared/room";
import { routeStations } from "./common";

export function backdrop(stage: Stage): { dispose(): void } {
  const route = routeStations({ route: DEFAULT_ROUTE });
  const world = new World(stage, route);
  const hosts = route.map(
    (st) =>
      new StationHost({
        stage,
        world,
        client: STATION_CLIENTS[st.id],
        variantIndex: 0,
        backend: new LocalBackend(stationDef(st.id), stationDef(st.id).variants[0]),
        subtitle: "",
        onBack: () => undefined,
      }),
  );
  world.setStates(new Map(route.map((r) => [r.id, "open"])));
  world.start();
  stage.controls.autoRotate = true;
  stage.controls.autoRotateSpeed = 0.35;
  stage.controls.enabled = false;
  return {
    dispose() {
      // A newer page may already show its own view; only clear the stage if it still shows this world.
      if (stage.current === world) stage.show(null);
      for (const host of hosts) host.dispose();
      world.dispose();
    },
  };
}
