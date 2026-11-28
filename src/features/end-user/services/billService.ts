
import API from "../../../services/http";

export interface Bill {
  id: string;
  userId: string;
  meterId: string;
  month: string;
  amount: number;
  dueDate: string;
  status: "Pending" | "Paid" | "Overdue";
}

export const getUserBills = async (
  userId: string
): Promise<Bill[]> => {
  const response = await API.get<Bill[]>("/bills");

  return response.data.filter(
    (bill) => String(bill.userId) === String(userId)
  );
};
