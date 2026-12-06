import { useContext } from "react";
import { ZoneAdminContext } from "./zone-admin-context";

export function useZoneAdmin() {
  const context = useContext(ZoneAdminContext);
  if (!context) throw new Error("useZoneAdmin must be used inside ZoneAdminProvider.");
  return context;
}
