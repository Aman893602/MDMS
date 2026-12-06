import { createContext } from "react";
import type { Zone } from "./types/zone";

export interface ZoneAdminContextValue {
  zones: Zone[];
  zoneId: string;
  zoneName: string;
  setZoneId: (zoneId: string) => void;
}

export const ZoneAdminContext = createContext<ZoneAdminContextValue | null>(null);
