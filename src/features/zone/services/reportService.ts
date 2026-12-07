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

export async function saveZoneSettings(settings: ZoneSettings) {
  const records = await API.get<SettingsRecord[]>(`/settings?zoneId=${encodeURIComponent(settings.zoneId)}`);
  const current = records.data[0];
  const values = {
    highConsumption: settings.highConsumption,
    alertThresholdKwh: settings.highConsumption,
    lowConsumption: settings.lowConsumption,
    abnormalFrequency: settings.abnormalFrequency,
    inactiveDuration: settings.inactiveDuration,
    emailNotifications: settings.emailNotifications,
    smsNotifications: settings.smsNotifications,
    dashboardNotifications: settings.dashboardNotifications,
  };
  return current
    ? API.patch<SettingsRecord>(`/settings/${encodeURIComponent(current.id)}`, values)
    : API.post<SettingsRecord>("/settings", { id: `ZS-${settings.zoneId}`, scope: "Zone", zoneId: settings.zoneId, ...values });
}

export const getConsumptionByMeter = (meterId: string, zoneId: string) =>
  getMeterReadings(meterId, zoneId);
