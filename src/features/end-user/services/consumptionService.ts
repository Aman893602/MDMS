
import API from "../../../services/http";

import type {
  DailyData,
  WeeklyData,
  MonthlyData,
} from "../types/consumption";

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

  return response.data.sort(
    (a, b) =>
      new Date(b.date).getTime() - new Date(a.date).getTime()
  );
};
