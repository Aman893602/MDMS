import API from "../../../services/http";
import type { Alert } from "../types/alert";
import type { Meter, MeterReading } from "../types/meter";
import type { ZoneSettings } from "../types/settings";
import { createZoneAuditLog } from "./auditService";
import { createZoneNotification } from "./notificationService";

export const getAlertsByZone = (zoneId: string) =>
  API.get<Alert[]>(`/alerts?zoneId=${zoneId}`);

export interface AlertPage { data: Alert[]; items: number; pages: number }

export const getAlertPageByZone = (zoneId: string, options: {
  page: number; perPage: number; search: string; status: string; severity: string; sort: string;
}) => {
  const where: Record<string, unknown> = { zoneId: { eq: zoneId } };
  if (options.status) where.status = { eq: options.status };
  if (options.severity) where.severity = { eq: options.severity };
  if (options.search.trim()) {
    const term = options.search.trim();
    where.or = ["id", "title", "meterId", "message"].map((field) => ({ [field]: { contains: term } }));
  }
  return API.get<AlertPage>("/alerts", { params: {
    _where: JSON.stringify(where),
    _page: options.page,
    _per_page: options.perPage,
    _sort: options.sort || "-createdAt",
  } });
};

export const getOpenAlertsByZone = (zoneId: string) =>
  API.get<Alert[]>(`/alerts?zoneId=${encodeURIComponent(zoneId)}`).then((response) => ({
    ...response,
    data: response.data.filter((alert) => alert.status !== "Resolved"),
  }));

export const getAlertsBySeverity = (
  zoneId: string,
  severity: Alert["severity"]
) =>
  API.get<Alert[]>(`/alerts?zoneId=${encodeURIComponent(zoneId)}&severity=${encodeURIComponent(severity)}`);

const alertTitles = {
  high: "High consumption threshold crossed",
  low: "Low consumption threshold crossed",
  frequency: "Abnormal reading frequency",
  inactive: "Inactive meter detected",
};

export async function syncAutomaticAlerts(
  zoneId: string,
  meters: Meter[],
  readings: MeterReading[],
  settings: ZoneSettings,
  actorId: string,
) {
  const existingResponse = await API.get<Alert[]>("/alerts", { params: { zoneId } });
  const existing = existingResponse.data.filter((alert) => alert.status !== "Resolved");
  const openKeys = new Set(existing.map((alert) => `${alert.meterId}:${alert.title}`));
  const newestZoneDate = readings.reduce(
    (latest, reading) => reading.date > latest ? reading.date : latest,
    "",
  );
  const anchorDate = newestZoneDate ? new Date(`${newestZoneDate}T00:00:00`) : new Date();
  const newAlerts: Alert[] = [];

  const latestByMeter = new Map<string, MeterReading>();
  readings.forEach((reading) => {
    const current = latestByMeter.get(reading.meterId);
    if (!current || reading.date > current.date) latestByMeter.set(reading.meterId, reading);
  });

  const nextId = existingResponse.data.reduce((highest, alert) => {
    const match = /^A(\d+)$/.exec(alert.id);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0) + 1;
  let sequence = 0;

  const create = async (
    meter: Meter,
    title: string,
    message: string,
    severity: Alert["severity"],
  ) => {
    const key = `${meter.id}:${title}`;
    if (openKeys.has(key)) return;
    openKeys.add(key);
    const alert: Alert = {
      id: `A${String(nextId + sequence).padStart(3, "0")}`,
      zoneId,
      meterId: meter.id,
      customerId: meter.customerId,
      userId: meter.customerId,
      title,
      message,
      severity,
      status: "Open",
      createdAt: new Date().toISOString(),
    };
    sequence += 1;
    await API.post<Alert>("/alerts", alert);
    newAlerts.push(alert);

    if (severity === "Critical" && settings.dashboardNotifications) {
      await createZoneNotification(actorId, {
        type: "MeterAlert",
        title: `Critical alert: ${meter.id}`,
        message,
      });
    }
  };

  for (const meter of meters.filter((item) => item.status === "Active")) {
    const latest = latestByMeter.get(meter.id);
    if (latest && latest.unitsConsumed > settings.highConsumption) {
      await create(meter, alertTitles.high, `${latest.unitsConsumed.toFixed(1)} kWh consumed; threshold is ${settings.highConsumption} kWh.`, "Critical");
    } else if (latest && latest.unitsConsumed > 0 && latest.unitsConsumed <= settings.lowConsumption) {
      await create(meter, alertTitles.low, `${latest.unitsConsumed.toFixed(1)} kWh consumed; low threshold is ${settings.lowConsumption} kWh.`, "Medium");
    }

    const recentCount = readings.filter((reading) => {
      if (reading.meterId !== meter.id) return false;
      const date = new Date(`${reading.date}T00:00:00`);
      const days = (anchorDate.getTime() - date.getTime()) / 86400000;
      return days >= 0 && days <= 7;
    }).length;
    if (recentCount < settings.abnormalFrequency) {
      await create(meter, alertTitles.frequency, `Only ${recentCount} readings received in 7 days; expected at least ${settings.abnormalFrequency}.`, "High");
    }

    if (latest) {
      const latestDate = new Date(`${latest.date}T00:00:00`);
      const daysSinceReading = (anchorDate.getTime() - latestDate.getTime()) / 86400000;
      if (daysSinceReading > settings.inactiveDuration) {
        await create(meter, alertTitles.inactive, `No reading has been received for ${Math.floor(daysSinceReading)} days.`, "Critical");
      }
    }
  }

  return newAlerts;
}

export async function acknowledgeZoneAlert(
  zoneId: string,
  alertId: string,
  actorId: string,
  actorName: string,
  notes: string,
) {
  const response = await API.get<Alert[]>("/alerts", { params: { id: alertId, zoneId } });
  const alert = response.data[0];
  if (!alert) throw new Error("This alert does not belong to your zone.");
  if (alert.status === "Resolved") throw new Error("A resolved alert cannot be acknowledged.");
  const updated = await API.patch<Alert>(`/alerts/${encodeURIComponent(alertId)}`, {
    status: "Acknowledged",
    acknowledgedAt: new Date().toISOString(),
    acknowledgedBy: actorId,
    acknowledgedNotes: notes,
  });
  await createZoneAuditLog({
    actorId,
    actorName,
    actorRole: "ZoneAdmin",
    action: "ACKNOWLEDGE",
    resourceType: "Alert",
    resourceId: alertId,
    zoneId,
    details: notes || "Alert acknowledged.",
  });
  return updated;
}

export async function resolveZoneAlert(
  zoneId: string,
  alertId: string,
  actorId: string,
  actorName: string,
  notes: string,
) {
  if (!notes.trim()) throw new Error("Resolution notes are required.");
  const response = await API.get<Alert[]>("/alerts", { params: { id: alertId, zoneId } });
  const alert = response.data[0];
  if (!alert) throw new Error("This alert does not belong to your zone.");
  if (alert.status === "Resolved") throw new Error("This alert is already resolved.");
  const updated = await API.patch<Alert>(`/alerts/${encodeURIComponent(alertId)}`, {
    status: "Resolved",
    resolvedAt: new Date().toISOString(),
    resolvedBy: actorId,
    resolutionNotes: notes,
  });
  await createZoneAuditLog({
    actorId,
    actorName,
    actorRole: "ZoneAdmin",
    action: "RESOLVE",
    resourceType: "Alert",
    resourceId: alertId,
    zoneId,
    details: notes,
  });
  return updated;
}
