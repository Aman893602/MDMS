
export interface DashboardUser {
  id: string;
  name: string;
  email: string;
  zoneId: string;
}

export interface DashboardZone {
  id: string;
  name: string;
}

export interface DashboardMeter {
  id: string;
  meterNumber: string;
  userId: string;
  lastSynced: string;
  status?: string;
}

export interface DashboardBill {
  id: string;
  userId: string;
  month: string;
  amount: number;
  dueDate: string;
  status: "Pending" | "Paid" | "Overdue";
}

export interface DashboardPayment {
  id: string;
  userId: string;
  billId: string;
  amount: number;
  paidOn: string;
  status: string;
}

export interface ChartPoint {
  label: string;
  units: number;
}

export interface DashboardChartData {
  hourly: ChartPoint[];
  weekly: ChartPoint[];
  monthly: ChartPoint[];
  yearly: ChartPoint[];
}
