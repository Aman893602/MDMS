import API from "../../../services/http";
import { getMeterReadings, getMeterReadingsByZone } from "./meterService";
import type { ZoneSettings } from "../types/settings";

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
  getMeterReadingsByZone(zoneId);

interface SettingsRecord {
  id: string;
  zoneId: string;
  alertThresholdKwh?: number;
  highConsumptionMultiplier?: number;
  outageMinutes?: number;
  highConsumption?: number;
  lowConsumption?: number;
  abnormalFrequency?: number;
  inactiveDuration?: number;
  emailNotifications?: boolean;
  smsNotifications?: boolean;
  dashboardNotifications?: boolean;
}

export const getZoneSettings = (zoneId: string) =>
  API.get<SettingsRecord[]>(`/settings?zoneId=${encodeURIComponent(zoneId)}`).then((response) => ({
    ...response,
    data: response.data.map((record): ZoneSettings => ({
      id: record.id,
      zoneId: record.zoneId,
      highConsumption: record.highConsumption ?? record.alertThresholdKwh ?? 500,
      lowConsumption: record.lowConsumption ?? 10,
      abnormalFrequency: record.abnormalFrequency ?? Math.round((record.highConsumptionMultiplier ?? 1) * 5),
      inactiveDuration: record.inactiveDuration ?? 30,
      emailNotifications: record.emailNotifications ?? true,
      smsNotifications: record.smsNotifications ?? false,
      dashboardNotifications: record.dashboardNotifications ?? true,
    })),
  }));

export const getConsumptionByMeter = (meterId: string) =>
  getMeterReadings(meterId);
