
export type AlertSeverity = "Critical" | "High" | "Medium" | "Low";
export type AlertStatus = "Open" | "Resolved";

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
