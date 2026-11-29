
import API from "../../../services/http";

import type {
  DailyData,
  WeeklyData,
  MonthlyData,
} from "../types/consumption";

// Fetch daily meter consumption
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

export const getUserDailyConsumption = async (
  userId: string,
  meterId?: string
): Promise<DailyData[]> => {
  const records = await getDailyConsumption();

  return records
    .filter((record) => {
      const matchesUser = String(record.userId) === String(userId);
      const matchesMeter =
        !meterId || String(record.meterId) === String(meterId);

      return matchesUser && matchesMeter;
    })
    .sort(
      (a, b) =>
        new Date(a.date).getTime() - new Date(b.date).getTime()
    );
};