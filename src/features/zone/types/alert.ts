export interface Alert {
  id: string;
  meterId: string;
  customerId?: string;
  userId?: string;
  zoneId: string;
  title: string;
  message: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  status: "Open" | "Acknowledged" | "Resolved";
  createdAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  acknowledgedNotes?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNotes?: string;
}