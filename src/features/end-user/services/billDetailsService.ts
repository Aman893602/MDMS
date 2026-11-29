
import API from "../../../services/http";
import type { Bill } from "./billService";

export interface BillDay {
  id: string;
  billId: string;
  date: string;
  reading: number;
  consumption: number;
  cost: number;
}

export interface BillDetailsData {
  bill: Bill;
  readings: BillDay[];
}

export const getBillDetails = async (
  billId: string
): Promise<BillDetailsData> => {
  const [billResponse, readingsResponse] = await Promise.all([
    API.get<Bill>(`/bills/${billId}`),
    API.get<BillDay[]>("/billDays"),
  ]);

  const readings = readingsResponse.data
    .filter((item) => String(item.billId) === String(billId))
    .sort(
      (a, b) =>
        new Date(a.date).getTime() - new Date(b.date).getTime()
    );

  return {
    bill: billResponse.data,
    readings,
  };
};
