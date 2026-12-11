
import API from "../../../services/http";

import type {
  DailyData,
  WeeklyData,
  MonthlyData,
} from "../types/consumption";

import type { LiveReadingsResponse } from "../types/dashboard";
import { onlyOwnedBy } from "./ownership";
import type { CustomerMeter } from "./userService";

// Latest status of one of the customer's meters
export interface MeterStatusRow {
  meterId: string;
  meterNumber: string;
  status: string;
  // Cumulative register at the latest reading
  latestReading: number | null;
  // Cumulative register at the previous recorded day
  previousReading: number | null;
  // Units consumed on the latest reading date
  consumption: number | null;
  readingDate: string | null;
  // Time of the latest reading (live sync time when available)
  readingTimestamp: string | null;
  lastSynced: string | null;
}

/**
 * Latest and previous reading per meter, from the saved daily readings and,
 * when the simulator is running, the live (not yet saved) reading of today.
 * Only meters and readings of the given meters are used.
 */
export const buildMeterStatusRows = (
  meters: CustomerMeter[],
  dailyRows: DailyData[],
  live: LiveReadingsResponse | null
): MeterStatusRow[] =>
  meters.map((meter) => {
    const saved = dailyRows
      .filter((row) => row.meterId === meter.id)
      .sort((a, b) => a.date.localeCompare(b.date));

    const liveMeter = live?.meters.find((item) => item.meterId === meter.id);
    const liveToday = liveMeter?.today ?? null;

    // A live reading replaces the saved row of the same day
    const history =
      liveToday && (saved.length === 0 || liveToday.date >= saved[saved.length - 1].date)
        ? [
            ...saved.filter((row) => row.date < liveToday.date),
            { date: liveToday.date, reading: liveToday.reading, units: liveToday.units },
          ]
        : saved;

    const latest = history[history.length - 1];
    const previous = history[history.length - 2];
    const lastSynced = liveMeter?.lastSynced ?? meter.lastSynced ?? null;

    return {
      meterId: meter.id,
      meterNumber: meter.meterNumber,
      status: meter.status,
      latestReading: latest ? Number(latest.reading) : meter.lastReading ?? null,
      previousReading: previous ? Number(previous.reading) : null,
      consumption: latest ? Number(latest.units) : null,
      readingDate: latest?.date ?? meter.lastReadingDate ?? null,
      readingTimestamp:
        liveToday && latest?.date === liveToday.date
          ? lastSynced
          : latest?.date ?? meter.lastReadingDate ?? null,
      lastSynced,
    };
  });

// Fetch all daily consumption records
export const getDailyConsumption = async (): Promise<DailyData[]> => {
  const response = await API.get<DailyData[]>("/dailyData");
  return response.data;
};

// Fetch weekly consumption
export const getWeeklyConsumption = async (): Promise<WeeklyData[]> => {
  const response = await API.get<WeeklyData[]>("/weeklyData");
  return response.data;
};

// Fetch monthly consumption
export const getMonthlyConsumption = async (): Promise<MonthlyData[]> => {
  const response = await API.get<MonthlyData[]>("/monthlyData");
  return response.data;
};

// Fetch daily readings for the logged-in customer
export const getUserDailyConsumption = async (
  userId: string
): Promise<DailyData[]> => {
  const response = await API.get<DailyData[]>("/dailyData", {
    params: { userId },
  });

  return onlyOwnedBy(response.data, userId).sort(
    (a, b) =>
      new Date(b.date).getTime() - new Date(a.date).getTime()
  );
};
