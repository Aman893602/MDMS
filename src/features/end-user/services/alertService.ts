
import API from "../../../services/http";
import type { Alert } from "../types/alerts";
import { onlyOwnedBy } from "./ownership";

// Request only the logged-in customer's alerts (previously every customer's
// alerts were downloaded and filtered in the browser).
export const getUserAlerts = async (
  userId: string
): Promise<Alert[]> => {
  const response = await API.get<Alert[]>("/alerts", {
    params: { userId },
  });

  return onlyOwnedBy(response.data, userId)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
    );
};
