import API from "../../../services/http";
import type { MeterReading } from "../types/meter";

export interface ConsumptionReport {
  id: string;
  zoneId: string;
  period: string;
  totalConsumption: number;
  averageConsumption: number;
  meterCount: number;
}

export const getConsumptionReports = (zoneId: string) =>
  API.get<ConsumptionReport[]>(`/consumptionReports?zoneId=${zoneId}`);

export const getZoneConsumption = (zoneId: string) =>
  API.get<MeterReading[]>(`/meterReadings?zoneId=${zoneId}`);

export const getZoneSettings = (zoneId: string) =>
  API.get<import("../types/settings").ZoneSettings[]>(`/zoneSettings?zoneId=${zoneId}`);

export const getConsumptionByMeter = (meterId: string) =>
  API.get<MeterReading[]>(`/meterReadings?meterId=${meterId}`);
