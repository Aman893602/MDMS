
import axios from "axios";

import API from "../../../services/http";

import type {
  DashboardUser,
  DashboardZone,
  DashboardMeter,
  DashboardBill,
  DashboardPayment,
  DashboardChartData,
  DailyReading,
  ChartPoint,
  LiveReadingsResponse,
} from "../types/dashboard";
import type { Alert } from "../types/alerts";

import { getUserAlerts } from "./alertService";
import { getUserNotifications } from "./notificationService";
import { onlyOwnedBy, RecordNotFoundError } from "./ownership";

export interface DashboardData {
  user: DashboardUser;
  zone: DashboardZone;
  meter: DashboardMeter | null;
  // All meters of the logged-in customer
  meters: DashboardMeter[];
  // null when notifications or alerts could not be loaded
  unreadNotifications: number | null;
  openAlerts: Alert[] | null;
  bills: DashboardBill[];
  payments: DashboardPayment[];
  readings: DailyReading[];
  chart: DashboardChartData;
  // Total units of the latest reading date across all the customer's meters
  latestDailyTotal: number | null;
  latestReadingDate: string | null;
  // Most recent meter synchronization across the customer's meters
  lastSynced: string | null;
  // True when live readings from the meter simulator were merged in
  liveFeed: boolean;
}

interface DashboardRequestOptions {
  signal?: AbortSignal;
}

// Live readings API of the meter simulator (development/demo only - see
// server/simulator.js). If it is not running, the dashboard uses the readings
// already saved in JSON Server.
const liveAPI = axios.create({
  baseURL: import.meta.env.VITE_SIMULATOR_URL || "http://localhost:4100",
  timeout: 5000,
});

export const getLiveReadings = async (
  userId: string,
  signal?: AbortSignal
): Promise<LiveReadingsResponse | null> => {
  try {
    const response = await liveAPI.get<LiveReadingsResponse>(
      "/api/live-readings",
      { params: { userId }, signal }
    );

    // Accept live data only for the requested customer
    return response.data.userId === userId ? response.data : null;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    return null;
  }
};

export interface HourlyReading {
  id: string;
  userId: string;
  meterId: string;
  date: string;
  hour: string;
  reading: number;
  units: number;
}

const formatDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export const groupByDate = (
  readings: DailyReading[]
): Map<string, number> => {
  const grouped = new Map<string, number>();

  readings.forEach((item) => {
    grouped.set(
      item.date,
      (grouped.get(item.date) ?? 0) + Number(item.units || 0)
    );
  });

  return grouped;
};

// Latest available day's hourly consumption,
// one value per hour across all the customer's meters
export const buildHourlyChart = (
  hourlyReadings: HourlyReading[]
): ChartPoint[] => {
  if (hourlyReadings.length === 0) return [];

  const latestDate = hourlyReadings.reduce(
    (latest, item) =>
      item.date > latest ? item.date : latest,
    hourlyReadings[0].date
  );

  const totals = new Map<string, number>();

  hourlyReadings
    .filter((item) => item.date === latestDate)
    .forEach((item) => {
      totals.set(
        item.hour,
        (totals.get(item.hour) ?? 0) + Number(item.units || 0)
      );
    });

  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hour, units]) => ({
      label: hour,
      units: Number(units.toFixed(3)),
    }));
};

// Overlay live (not yet checkpointed) readings on the saved readings.
// Rows are matched per meter and date (and hour), so live values replace the
// saved values of the same period instead of being counted twice.
export const mergeLiveReadings = (
  userId: string,
  readings: DailyReading[],
  hourlyReadings: HourlyReading[],
  live: LiveReadingsResponse
): { readings: DailyReading[]; hourlyReadings: HourlyReading[] } => {
  const daily = new Map(
    readings.map((item) => [`${item.meterId}|${item.date}`, item])
  );

  const hourly = new Map(
    hourlyReadings.map((item) => [
      `${item.meterId}|${item.date}|${item.hour}`,
      item,
    ])
  );

  live.meters.forEach((meter) => {
    if (meter.today) {
      const key = `${meter.meterId}|${meter.today.date}`;
      const saved = daily.get(key);

      daily.set(key, {
        id: saved?.id ?? `live-${key}`,
        billId: saved?.billId ?? "",
        userId,
        meterId: meter.meterId,
        date: meter.today.date,
        reading: meter.today.reading,
        units: meter.today.units,
      });
    }

    meter.hours.forEach((hour) => {
      const key = `${meter.meterId}|${hour.date}|${hour.hour}`;
      const saved = hourly.get(key);

      hourly.set(key, {
        id: saved?.id ?? `live-${key}`,
        userId,
        meterId: meter.meterId,
        date: hour.date,
        hour: hour.hour,
        reading: hour.reading,
        units: hour.units,
      });
    });
  });

  return {
    readings: [...daily.values()],
    hourlyReadings: [...hourly.values()],
  };
};

const latestTimestamp = (
  values: (string | null | undefined)[]
): string | null =>
  values.reduce<string | null>((latest, value) => {
    if (!value || Number.isNaN(new Date(value).getTime())) return latest;

    return !latest ||
      new Date(value).getTime() > new Date(latest).getTime()
      ? value
      : latest;
  }, null);

// Latest seven days
export const buildWeeklyChart = (
  groupedData: Map<string, number>,
  referenceDate: Date
): ChartPoint[] => {
  const result: ChartPoint[] = [];

  for (let i = 6; i >= 0; i--) {
    const date = new Date(referenceDate);
    date.setDate(date.getDate() - i);

    const dateKey = formatDateKey(date);

    result.push({
      label: date.toLocaleDateString("en-IN", {
        weekday: "short",
      }),
      units: Number(
        (groupedData.get(dateKey) ?? 0).toFixed(2)
      ),
    });
  }

  return result;
};

// Weekly buckets for the reference month
export const buildMonthlyChart = (
  groupedData: Map<string, number>,
  referenceDate: Date
): ChartPoint[] => {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weekCount = Math.ceil(daysInMonth / 7);

  const weeklyTotals = Array.from(
    { length: weekCount },
    () => 0
  );

  groupedData.forEach((units, dateKey) => {
    const [recordYear, recordMonth, recordDay] =
      dateKey.split("-").map(Number);

    if (
      recordYear === year &&
      recordMonth === month + 1
    ) {
      const weekIndex = Math.floor((recordDay - 1) / 7);
      weeklyTotals[weekIndex] += units;
    }
  });

  return weeklyTotals.map((units, index) => ({
    label: `Week ${index + 1}`,
    units: Number(units.toFixed(2)),
  }));
};

// Latest twelve months
export const buildYearlyChart = (
  groupedData: Map<string, number>,
  referenceDate: Date
): ChartPoint[] => {
  const monthlyTotals = new Map<string, number>();

  groupedData.forEach((units, dateKey) => {
    const monthKey = dateKey.slice(0, 7);

    monthlyTotals.set(
      monthKey,
      (monthlyTotals.get(monthKey) ?? 0) + units
    );
  });

  const result: ChartPoint[] = [];

  for (let i = 11; i >= 0; i--) {
    const date = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth() - i,
      1
    );

    const monthKey = `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, "0")}`;

    result.push({
      label: date.toLocaleDateString("en-IN", {
        month: "short",
        year: "2-digit",
      }),
      units: Number(
        (monthlyTotals.get(monthKey) ?? 0).toFixed(2)
      ),
    });
  }

  return result;
};

export const getDashboardData = async (
  userId: string,
  options: DashboardRequestOptions = {}
): Promise<DashboardData> => {
  const { signal } = options;

  // Fetch logged-in customer
  const userResponse = await API.get<DashboardUser>(
    `/users/${userId}`,
    { signal }
  );

  const user = userResponse.data;

  // The End User dashboard is only for the logged-in customer's own account
  if (!user || String(user.id) !== String(userId) || user.role !== "Customer") {
    throw new RecordNotFoundError("Customer");
  }

  // Fetch all customer-specific dashboard records
  const [
    zoneResponse,
    meterResponse,
    billResponse,
    paymentResponse,
    readingResponse,
    hourlyResponse,
    live,
    notifications,
    alerts,
  ] = await Promise.all([
    API.get<DashboardZone>(`/zones/${user.zoneId}`, { signal }),

    API.get<DashboardMeter[]>("/meters", {
      params: { userId },
      signal,
    }),

    API.get<DashboardBill[]>("/bills", {
      params: { userId },
      signal,
    }),

    API.get<DashboardPayment[]>("/payments", {
      params: { userId, status: "Paid" },
      signal,
    }),

    API.get<DailyReading[]>("/dailyData", {
      params: { userId },
      signal,
    }),

    API.get<HourlyReading[]>("/hourlyReadings", {
      params: { userId },
      signal,
    }),

    getLiveReadings(userId, signal),

    // Notifications and alerts are supplementary: the dashboard still
    // loads if they are unavailable.
    getUserNotifications(userId).catch(() => null),

    getUserAlerts(userId).catch(() => null),
  ]);

  // Keep only records owned by the logged-in customer
  const meters = onlyOwnedBy(meterResponse.data, userId);
  const ownedMeterIds = new Set(meters.map((meter) => meter.id));

  const ownLive = live
    ? {
        ...live,
        meters: live.meters.filter((meter) => ownedMeterIds.has(meter.meterId)),
      }
    : null;

  const ownReadings = onlyOwnedBy(readingResponse.data, userId);
  const ownHourly = onlyOwnedBy(hourlyResponse.data, userId);

  const merged = ownLive
    ? mergeLiveReadings(userId, ownReadings, ownHourly, ownLive)
    : {
        readings: ownReadings,
        hourlyReadings: ownHourly,
      };

  // Sort bills by latest due date
  const bills = onlyOwnedBy(billResponse.data, userId).sort(
    (a, b) =>
      new Date(b.dueDate).getTime() -
      new Date(a.dueDate).getTime()
  );

  // Sort successful payments by latest payment date
  const payments = onlyOwnedBy(paymentResponse.data, userId)
    .filter(
      (payment) =>
        payment.status?.toLowerCase() === "paid"
    )
    .sort(
      (a, b) =>
        new Date(b.paidOn).getTime() -
        new Date(a.paidOn).getTime()
    );

  // Sort daily readings from oldest to latest
  const readings = [...merged.readings].sort(
    (a, b) =>
      new Date(a.date).getTime() -
      new Date(b.date).getTime()
  );

  // Sort hourly readings by date and hour
  const hourlyReadings = [...merged.hourlyReadings].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.hour.localeCompare(b.hour)
  );

  const groupedData = groupByDate(readings);

  // Latest reading date, totalled across all the customer's meters
  const latestReadingDate =
    readings.length > 0 ? readings[readings.length - 1].date : null;

  const latestDailyTotal =
    latestReadingDate !== null
      ? Number((groupedData.get(latestReadingDate) ?? 0).toFixed(2))
      : null;

  const lastSynced = latestTimestamp([
    ...meters.map((meter) => meter.lastSynced),
    ...(ownLive?.meters.map((meter) => meter.lastSynced) ?? []),
  ]);

  // Use latest daily reading date as reference
  const referenceDate =
    readings.length > 0
      ? new Date(`${readings[readings.length - 1].date}T12:00:00`)
      : new Date();

  const chart: DashboardChartData = {
    hourly: buildHourlyChart(hourlyReadings),
    weekly: buildWeeklyChart(groupedData, referenceDate),
    monthly: buildMonthlyChart(groupedData, referenceDate),
    yearly: buildYearlyChart(groupedData, referenceDate),
  };

  return {
    user,
    zone: zoneResponse.data,
    meter: meters[0] ?? null,
    meters,
    bills,
    payments,
    readings,
    chart,
    latestDailyTotal,
    latestReadingDate,
    lastSynced,
    liveFeed: ownLive !== null,
    unreadNotifications:
      notifications !== null
        ? notifications.filter((item) => !item.isRead).length
        : null,
    openAlerts:
      alerts !== null
        ? alerts.filter((alert) => alert.status === "Open")
        : null,
  };
};
