import type { MeterReading } from "../types/meter";

export interface ZoneChartPoint {
  id: string;
  date: string;
  units: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const sumByDate = (readings: MeterReading[]) => {
  const totals = new Map<string, number>();
  readings.forEach((reading) => totals.set(reading.date, (totals.get(reading.date) ?? 0) + Number(reading.unitsConsumed || 0)));
  return totals;
};
const point = (id: string, date: string, units: number): ZoneChartPoint => ({ id, date, units: Number(units.toFixed(1)) });

export function aggregateDay(readings: Array<MeterReading & { hour?: string }>, day = new Date()): ZoneChartPoint[] {
  const key = dateKey(day);
  const grouped = new Map<number, number>();
  readings.filter((reading) => reading.date === key).forEach((reading) => {
    const hour = reading.hour ? Number(reading.hour.slice(0, 2)) : new Date(`${reading.date}T00:00:00`).getHours();
    grouped.set(hour, (grouped.get(hour) ?? 0) + Number(reading.unitsConsumed || 0));
  });
  return Array.from({ length: 24 }, (_, hour) => point(`${key}-${hour}`, `${String(hour).padStart(2, "0")}:00`, grouped.get(hour) ?? 0));
}

export function aggregateWeek(readings: MeterReading[], anchor = new Date()): ZoneChartPoint[] {
  const date = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  const totals = sumByDate(readings);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(date.getTime() + index * DAY_MS);
    const key = dateKey(day);
    return point(key, day.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }), totals.get(key) ?? 0);
  });
}

export function aggregateMonth(readings: MeterReading[], anchor = new Date()): ZoneChartPoint[] {
  const totals = sumByDate(readings);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  const weekly = Array.from({ length: 5 }, () => 0);
  for (let day = 1; day <= days; day += 1) {
    const key = dateKey(new Date(year, month, day));
    weekly[Math.min(4, Math.floor((day - 1) / 7))] += totals.get(key) ?? 0;
  }
  return weekly.map((units, index) => point(`${year}-${month + 1}-week-${index + 1}`, `Week ${index + 1}`, units));
}

export function aggregateYear(readings: MeterReading[], anchor = new Date()): ZoneChartPoint[] {
  const totals = sumByDate(readings);
  const year = anchor.getFullYear();
  const monthly = Array.from({ length: 12 }, () => 0);
  totals.forEach((units, key) => {
    const [readingYear, readingMonth] = key.split("-").map(Number);
    if (readingYear === year && readingMonth >= 1 && readingMonth <= 12) monthly[readingMonth - 1] += units;
  });
  return monthly.map((units, index) => point(`${year}-${index + 1}`, new Date(year, index, 1).toLocaleDateString("en-IN", { month: "short" }), units));
}
