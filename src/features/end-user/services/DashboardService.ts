
import API from "../../../services/http";
import type {
  DashboardUser,
  DashboardZone,
  DashboardMeter,
  DashboardBill,
  DashboardPayment,
  DashboardChartData,
} from "../types/dashboard";

export const getDashboardData = async (userId: string) => {
  const userResponse = await API.get<DashboardUser>(
    `/users/${userId}`
  );

  const user = userResponse.data;

  const [
    zoneResponse,
    meterResponse,
    billResponse,
    paymentResponse,
    chartResponse,
  ] = await Promise.all([
    API.get<DashboardZone>(`/zones/${user.zoneId}`),
    API.get<DashboardMeter[]>("/meters"),
    API.get<DashboardBill[]>("/bills"),
    API.get<DashboardPayment[]>("/payments"),
    API.get<DashboardChartData>("/dashboardChart/1"),
  ]);

  const meters = meterResponse.data.filter(
    (meter) => String(meter.userId) === String(userId)
  );

  const bills = billResponse.data
    .filter((bill) => String(bill.userId) === String(userId))
    .sort(
      (a, b) =>
        new Date(b.dueDate).getTime() -
        new Date(a.dueDate).getTime()
    );

  const payments = paymentResponse.data
    .filter(
      (payment) =>
        String(payment.userId) === String(userId) &&
        payment.status === "Paid"
    )
    .sort(
      (a, b) =>
        new Date(b.paidOn).getTime() -
        new Date(a.paidOn).getTime()
    );

  return {
    user,
    zone: zoneResponse.data,
    meter: meters[0] ?? null,
    bills,
    payments,
    chart: chartResponse.data,
  };
};
