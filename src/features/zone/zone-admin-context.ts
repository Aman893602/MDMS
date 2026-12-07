import { createContext } from "react";

export interface ZoneAdminContextValue {
  zoneId: string;
  zoneName: string;
  isLoading: boolean;
  error: string;
}

export const ZoneAdminContext = createContext<ZoneAdminContextValue | null>(null);
