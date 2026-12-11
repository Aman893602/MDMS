import API from "../../../services/http";
import { onlyOwnedBy } from "./ownership";

export interface CustomerMeter {
  id: string;
  meterNumber: string;
  userId: string;
  status: string;
  tariffCategory?: string;
  address?: string;
  lastReading?: number;
  lastReadingDate?: string;
  lastSynced?: string;
}

// Meters of the logged-in customer only
export const getUserMeters = async (
  userId: string,
  signal?: AbortSignal
): Promise<CustomerMeter[]> => {
  const response = await API.get<CustomerMeter[]>("/meters", {
    params: { userId },
    signal,
  });

  return onlyOwnedBy(response.data, userId).sort((a, b) =>
    a.id.localeCompare(b.id)
  );
};

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  zoneId: string;
}

export interface Zone {
  id: string;
  name: string;
}

export const getUserById = (userId: string) => {
  return API.get<User>(`/users/${userId}`);
};

export const getZoneById = (zoneId: string) => {
  return API.get<Zone>(`/zones/${zoneId}`);
};