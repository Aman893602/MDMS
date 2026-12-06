import API from "../../../services/http";
import type { Alert } from "../types/alert";

export const getAlerts = () => API.get<Alert[]>("/alerts");

export const getAlertById = (id: string) =>
  API.get<Alert>(`/alerts/${id}`);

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
  API.get<Alert[]>(`/alerts?zoneId=${zoneId}&status=Open`);

export const getAlertsBySeverity = (
  zoneId: string,
  severity: Alert["severity"]
) =>
  API.get<Alert[]>(`/alerts?zoneId=${zoneId}&severity=${severity}`);
