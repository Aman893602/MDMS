
import API from "../../../services/http";
import type { Bill } from "./billService";
import type { CustomerMeter } from "./userService";
import { assertOwnedBy, onlyOwnedBy } from "./ownership";

// One day of a bill, as stored in billDays
export interface BillDay {
  id: string;
  billId: string;
  userId?: string;
  meterId?: string;
  date: string;
  // Cumulative meter register at the end of the day
  reading: number;
  // Units consumed that day
  units: number;
  cost: number;
}

export interface BillDetailsData {
  bill: Bill;
  meter: CustomerMeter | null;
  readings: BillDay[];
}

export const getBillDetails = async (
  billId: string,
  userId: string
): Promise<BillDetailsData> => {
  const billResponse = await API.get<Bill>(
    `/bills/${encodeURIComponent(billId)}`
  );

  // Another customer's bill is reported as "not found"
  const bill = assertOwnedBy(billResponse.data, userId, "Bill");

  const [readingsResponse, meter] = await Promise.all([
    // Request only this bill's days instead of every customer's billDays
    API.get<BillDay[]>("/billDays", {
      params: { billId: bill.id },
    }),

    API.get<CustomerMeter>(`/meters/${encodeURIComponent(bill.meterId)}`)
      .then((response) =>
        String(response.data.userId) === String(userId)
          ? response.data
          : null
      )
      .catch(() => null),
  ]);

  const readings = onlyOwnedBy(readingsResponse.data, userId)
    .filter((item) => String(item.billId) === String(bill.id))
    .sort(
      (a, b) =>
        new Date(a.date).getTime() - new Date(b.date).getTime()
    );

  return { bill, meter, readings };
};
