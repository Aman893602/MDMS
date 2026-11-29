
import API from "../../../services/http";
import type { Alert } from "../types/alerts";

export const getUserAlerts = async (
  userId: string
): Promise<Alert[]> => {
  const response = await API.get<Alert[]>("/alerts");

  return response.data
    .filter((alert) => String(alert.userId) === String(userId))
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
    );
};
