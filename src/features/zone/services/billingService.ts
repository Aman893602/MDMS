import API from "../../../services/http";

export interface ZoneBill {
  id: string;
  userId: string;
  meterId: string;
  zoneId: string;
  month: string;
  monthKey: string;
  amount: number;
  dueDate: string;
  status: "Paid" | "Pending" | "Overdue" | "Unpaid";
  units: number;
  tariffCategory: string;
  generatedDate: string;
}

export interface ZoneBillingSummary {
  bills: ZoneBill[];
  totalBilled: number;
  paidTotal: number;
  outstandingBalance: number;
  paidBills: number;
  unpaidBills: number;
}

export async function getZoneBillingSummary(zoneId: string): Promise<ZoneBillingSummary> {
  const response = await API.get<ZoneBill[]>("/bills", { params: { zoneId } });
  const bills = [...response.data].sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  const paidBills = bills.filter((bill) => bill.status === "Paid");
  const unpaidBills = bills.filter((bill) => bill.status !== "Paid");
  return {
    bills,
    totalBilled: bills.reduce((sum, bill) => sum + Number(bill.amount || 0), 0),
    paidTotal: paidBills.reduce((sum, bill) => sum + Number(bill.amount || 0), 0),
    outstandingBalance: unpaidBills.reduce((sum, bill) => sum + Number(bill.amount || 0), 0),
    paidBills: paidBills.length,
    unpaidBills: unpaidBills.length,
  };
}
