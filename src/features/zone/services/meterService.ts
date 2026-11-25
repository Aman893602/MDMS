import API from "../../../services/http";
import type { Meter, MeterReading } from "../types/meter";

export const getMeters = () => API.get<Meter[]>("/meters");

export const getMeterById = (id: string) =>
  API.get<Meter>(`/meters/${id}`);

export const getMetersByZone = (zoneId: string) =>
  API.get<Meter[]>(`/meters?zoneId=${zoneId}`);

export const getMetersByZoneAndStatus = (zoneId: string, status: string) =>
  API.get<Meter[]>(`/meters?zoneId=${zoneId}&status=${status}`);

export const getMetersByCustomer = (customerId: string) =>
  API.get<Meter[]>(`/meters?customerId=${customerId}`);

export const getMeterReadings = (meterId: string) =>
  API.get<MeterReading[]>(`/meterReadings?meterId=${meterId}`);

export const getRecentMeterReadings = (meterId: string, limit = 10) =>
  API.get<MeterReading[]>(
    `/meterReadings?meterId=${meterId}&_sort=date&_order=desc&_limit=${limit}`
  );
