import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../auth/context/AuthContext";
import { getZoneForAdmin } from "./services/zoneService";
import type { Zone } from "./types/zone";
import { ZoneAdminContext } from "./zone-admin-context";

export function ZoneAdminProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [zoneState, setZoneState] = useState<{
    requestKey: string;
    zone: Zone | null;
    error: string;
  }>({ requestKey: "", zone: null, error: "" });
  const zoneId = user?.role === "zone" ? user.zoneId ?? "" : "";
  const requestKey = user?.role === "zone" && zoneId ? `${user.id}:${zoneId}` : "";

  useEffect(() => {
    let active = true;
    if (!requestKey || !user || !zoneId) return;

    getZoneForAdmin(user.id, zoneId)
      .then(({ data }) => {
        if (active) setZoneState({ requestKey, zone: data, error: "" });
      })
      .catch(() => {
        if (active) setZoneState({ requestKey, zone: null, error: "Your assigned zone could not be loaded." });
      });

    return () => {
      active = false;
    };
  }, [requestKey, user, zoneId]);

  const stateMatchesSession = Boolean(requestKey && zoneState.requestKey === requestKey);
  const value = useMemo(
    () => ({
      zoneId,
      zoneName: stateMatchesSession ? zoneState.zone?.name ?? "" : "",
      isLoading: Boolean(requestKey && !stateMatchesSession),
      error: user?.role !== "zone" || !zoneId
        ? "Your account is not assigned to a zone."
        : stateMatchesSession
          ? zoneState.error
          : "",
    }),
    [zoneId, requestKey, stateMatchesSession, zoneState, user?.role],
  );

  return (
    <ZoneAdminContext.Provider value={value}>
      {children}
    </ZoneAdminContext.Provider>
  );
}
