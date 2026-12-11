export interface DashboardUser {
  id: string;
  name: string;
  email: string;
  zoneId: string;
  role?: string;
}

export interface DashboardZone {
  id: string;
  name: string;
}

export interface DashboardMeter {
  id: string;
  meterNumber: string;
  userId: string;
  lastSynced?: string;
  lastReadingDate?: string;
  lastReading?: number;
  status?: string;
}

export interface DashboardBill {
  id: string;
  userId: string;
  meterId: string;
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

export interface DailyReading {
  id: string;
  userId: string;
  meterId: string;
  billId: string;
  date: string;
  reading: number;
  units: number;
}

export interface DashboardChartData {
  hourly: ChartPoint[];
  weekly: ChartPoint[];
  monthly: ChartPoint[];
  yearly: ChartPoint[];
}

// Phase 3 - live readings served by the meter simulator (npm run simulator)
export interface LiveHourReading {
  date: string;
  hour: string;
  units: number;
  reading: number;
}

export interface LiveMeterSnapshot {
  meterId: string;
  active: boolean;
  register: number;
  lastSynced: string | null;
  today: {
    date: string;
    units: number;
    reading: number;
  } | null;
  hours: LiveHourReading[];
}

export interface LiveReadingsResponse {
  userId: string;
  generatedAt: string;
  meters: LiveMeterSnapshot[];
}