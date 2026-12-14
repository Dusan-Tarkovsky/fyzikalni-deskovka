// Registry of station rules (server + client).
import { paka } from "./paka";
import { hydraulika } from "./hydraulika";
import { pristresek } from "./pristresek";
import { barely } from "./barely";
import { kladky } from "./kladky";
import { stavba } from "./stavba";
import { vor } from "./vor";
import type { AnyStationDef, StationId } from "./types";

export const STATIONS: Record<StationId, AnyStationDef> = {
  paka,
  hydraulika,
  pristresek,
  barely,
  kladky,
  stavba,
  vor,
};

export const stationDef = (id: StationId): AnyStationDef => STATIONS[id];

export const isStationId = (x: unknown): x is StationId => typeof x === "string" && Object.hasOwn(STATIONS, x);
