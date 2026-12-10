
export type AlertSeverity = "Critical" | "High" | "Medium" | "Low";
// Shared alert lifecycle: Open -> Acknowledged -> Resolved (Zone Admins act on it).
export type AlertStatus = "Open" | "Acknowledged" | "Resolved";

export interface Alert {
  id: string;
  zoneId: string;
  meterId: string;
  userId: string;
  title: string;
  message: string;
  severity: AlertSeverity;
  status: AlertStatus;
  createdAt: string;
  source: string;
}
