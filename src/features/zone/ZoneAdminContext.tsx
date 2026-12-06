import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getZones } from "./services/zoneService";
import type { Zone } from "./types/zone";

/* eslint-disable react-refresh/only-export-components */

interface ZoneAdminContextValue {
  zones: Zone[];
  zoneId: string;
  zoneName: string;
  setZoneId: (zoneId: string) => void;
}

const ZoneAdminContext = createContext<ZoneAdminContextValue | null>(null);

export function ZoneAdminProvider({ children }: { children: ReactNode }) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [zoneId, setZoneIdState] = useState(() => localStorage.getItem("mdms.zoneId") ?? "Z001");

  useEffect(() => {
    getZones().then(({ data }) => {
      setZones(data);
      if (!data.some((zone) => zone.id === zoneId) && data[0]) {
        localStorage.setItem("mdms.zoneId", data[0].id);
        setZoneIdState(data[0].id);
      }
    }).catch(() => setZones([]));
  }, [zoneId]);

  const setZoneId = (nextZoneId: string) => {
    localStorage.setItem("mdms.zoneId", nextZoneId);
    setZoneIdState(nextZoneId);
  };

  const value = useMemo(() => ({
    zones,
    zoneId,
    zoneName: zones.find((zone) => zone.id === zoneId)?.name ?? "Mangalore North",
    setZoneId,
  }), [zones, zoneId]);

  return <ZoneAdminContext.Provider value={value}>{children}</ZoneAdminContext.Provider>;
}

export function useZoneAdmin() {
  const context = useContext(ZoneAdminContext);
  if (!context) throw new Error("useZoneAdmin must be used inside ZoneAdminProvider.");
  return context;
}
