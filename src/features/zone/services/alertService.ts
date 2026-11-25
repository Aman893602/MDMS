import API from "../../../services/http";
import type { Alert } from "../types/alert";

export const getAlerts = () => API.get<Alert[]>("/alerts");

export const getAlertById = (id: string) =>
  API.get<Alert>(`/alerts/${id}`);

export const getAlertsByZone = (zoneId: string) =>
  API.get<Alert[]>(`/alerts?zoneId=${zoneId}`);

export const getOpenAlertsByZone = (zoneId: string) =>
  API.get<Alert[]>(`/alerts?zoneId=${zoneId}&status=Open`);

export const getAlertsBySeverity = (
  zoneId: string,
  severity: Alert["severity"]
) =>
  API.get<Alert[]>(`/alerts?zoneId=${zoneId}&severity=${severity}`);