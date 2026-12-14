// Registry of station scenes (client side).
import type { StationId } from "../../shared/stations/types";
import { pakaClient } from "./paka";
import { hydraulikaClient } from "./hydraulika";
import { pristresekClient } from "./pristresek";
import { barelyClient } from "./barely";
import { kladkyClient } from "./kladky";
import { stavbaClient } from "./stavba";
import { vorClient } from "./vor";
import type { StationClient } from "./types";

export const STATION_CLIENTS: Record<StationId, StationClient> = {
  paka: pakaClient,
  hydraulika: hydraulikaClient,
  pristresek: pristresekClient,
  barely: barelyClient,
  kladky: kladkyClient,
  stavba: stavbaClient,
  vor: vorClient,
};
