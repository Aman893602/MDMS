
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
} from "../types/dashboard";

export interface DashboardData {
  user: DashboardUser;
  zone: DashboardZone;
  meter: DashboardMeter | null;
  bills: DashboardBill[];
  payments: DashboardPayment[];
  readings: DailyReading[];
  chart: DashboardChartData;
}

interface HourlyReading {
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

const groupByDate = (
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

// Latest available day's hourly consumption
const buildHourlyChart = (
  hourlyReadings: HourlyReading[]
): ChartPoint[] => {
  if (hourlyReadings.length === 0) return [];

  const latestDate = hourlyReadings.reduce(
    (latest, item) =>
      item.date > latest ? item.date : latest,
    hourlyReadings[0].date
  );

  return hourlyReadings
    .filter((item) => item.date === latestDate)
    .sort((a, b) => a.hour.localeCompare(b.hour))
    .map((item) => ({
      label: item.hour,
      units: Number(item.units || 0),
    }));
};

// Latest seven days
const buildWeeklyChart = (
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
const buildMonthlyChart = (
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
const buildYearlyChart = (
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
  userId: string
): Promise<DashboardData> => {
  // Fetch logged-in customer
  const userResponse = await API.get<DashboardUser>(
    `/users/${userId}`
  );

  const user = userResponse.data;

  // Fetch all customer-specific dashboard records
  const [
    zoneResponse,
    meterResponse,
    billResponse,
    paymentResponse,
    readingResponse,
    hourlyResponse,
  ] = await Promise.all([
    API.get<DashboardZone>(`/zones/${user.zoneId}`),

    API.get<DashboardMeter[]>("/meters", {
      params: { userId },
    }),

    API.get<DashboardBill[]>("/bills", {
      params: { userId },
    }),

    API.get<DashboardPayment[]>("/payments", {
      params: { userId, status: "Paid" },
    }),

    API.get<DailyReading[]>("/dailyData", {
      params: { userId },
    }),

    API.get<HourlyReading[]>("/hourlyReadings", {
      params: { userId },
    }),
  ]);

  // Sort bills by latest due date
  const bills = [...billResponse.data].sort(
    (a, b) =>
      new Date(b.dueDate).getTime() -
      new Date(a.dueDate).getTime()
  );

  // Sort successful payments by latest payment date
  const payments = [...paymentResponse.data]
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
  const readings = [...readingResponse.data].sort(
    (a, b) =>
      new Date(a.date).getTime() -
      new Date(b.date).getTime()
  );

  // Sort hourly readings by date and hour
  const hourlyReadings = [...hourlyResponse.data].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.hour.localeCompare(b.hour)
  );

  const groupedData = groupByDate(readings);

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
    meter: meterResponse.data[0] ?? null,
    bills,
    payments,
    readings,
    chart,
  };
};
