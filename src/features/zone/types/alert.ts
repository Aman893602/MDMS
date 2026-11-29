export interface Alert {
  id: string;
  meterId: string;
  customerId: string;
  zoneId: string;
  title: string;
  message: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  status: "Open" | "Resolved";
  createdAt: string;
  resolvedAt?: string;
}