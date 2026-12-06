export interface DashboardUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  zoneId: string;
  meterId?: string;
}

export interface DashboardZone {
  id: string;
  name: string;
}

export interface DashboardMeter {
  id: string;
  userId: string;
  status: string;
  lastSynced?: string;
}

export interface DashboardBill {
  id: string;
  userId: string;
  amount: number;
  month: string;
  dueDate: string;
  status: "Pending" | "Paid" | "Overdue";
}

export interface DashboardPayment {
  id: string;
  userId: string;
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