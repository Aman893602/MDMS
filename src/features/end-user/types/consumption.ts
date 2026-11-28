
export interface DailyData {
  id: string;
  billId: string;
  userId: string;
  meterId: string;
  date: string;
  reading: number;
  units: number;
  cost: number;
  notes: string;
}

export interface WeeklyData {
  id: string;
  week: string;
  units: number;
}

export interface MonthlyData {
  id: string;
  month: string;
  units: number;
}

// Meter data table record
export interface MeterReading {
  id: string;
  date: string;
  reading: number;
  units: number;
  difference: number;
  notes: string;
}

// Date range filter
export interface DateRange {
  startDate: string;
  endDate: string;
}

// Chart data
export interface ConsumptionChartPoint {
  date: string;
  current: number | null;
  previous: number | null;
}

