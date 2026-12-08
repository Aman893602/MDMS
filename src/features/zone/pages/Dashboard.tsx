import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getHourlyReadingsByZone, getMetersByZone, type ZoneHourlyReading } from "../services/meterService";
import { getOpenAlertsByZone } from "../services/alertService";
import { getZoneConsumption } from "../services/reportService";
import ZoneStatCard from "../components/ZoneStatCard";
import ZoneConsumptionChart from "../components/ZoneConsumptionChart";
import type { Meter, MeterReading } from "../types/meter";
import type { Alert } from "../types/alert";
import { useZoneAdmin } from "../useZoneAdmin";
import { useAuth } from "../../auth/context/AuthContext";
import { aggregateDay, aggregateMonth, aggregateWeek, aggregateYear } from "../utils/aggregation";
import { syncAutomaticAlerts } from "../services/alertService";
import { getZoneSettings } from "../services/reportService";
import { getZoneBillingSummary, type ZoneBillingSummary } from "../services/billingService";
import { getCustomersByZone } from "../services/userService";

const latestReadingDate = (readings: Array<{ date: string }>) =>
  readings.reduce((latest, reading) => reading.date > latest ? reading.date : latest, "");

function Dashboard() {
  const navigate = useNavigate();
  const { zoneId, zoneName } = useZoneAdmin();
  const { user } = useAuth();
  const [meters, setMeters] = useState<Meter[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [hourlyReadings, setHourlyReadings] = useState<ZoneHourlyReading[]>([]);
  const [range, setRange] = useState<"Day" | "Week" | "Month" | "Year">("Week");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastSynced, setLastSynced] = useState("");
  const [customerCount, setCustomerCount] = useState(0);
  const [billing, setBilling] = useState<ZoneBillingSummary | null>(null);

  const loadLiveData = useCallback(async () => {
    if (!zoneId || !user?.id) return;
    try {
      const [meterResult, readingResult, settingsResult] = await Promise.all([
      getMetersByZone(zoneId),
      getZoneConsumption(zoneId),
      getZoneSettings(zoneId),
      ]);
      await syncAutomaticAlerts(zoneId, meterResult.data, readingResult.data, settingsResult.data[0] ?? {
        id: "",
        zoneId,
        highConsumption: 500,
        lowConsumption: 10,
        abnormalFrequency: 5,
        inactiveDuration: 30,
        emailNotifications: true,
        smsNotifications: false,
        dashboardNotifications: true,
      }, user.id);
      const [refreshedMeters, refreshedAlerts, refreshedReadings, refreshedHourly, refreshedBilling, refreshedCustomers] = await Promise.all([
        getMetersByZone(zoneId),
        getOpenAlertsByZone(zoneId),
        getZoneConsumption(zoneId),
        getHourlyReadingsByZone(zoneId),
        getZoneBillingSummary(zoneId),
        getCustomersByZone(zoneId),
      ]);
      setMeters(refreshedMeters.data);
      setAlerts(refreshedAlerts.data);
      setReadings(refreshedReadings.data);
      setHourlyReadings(refreshedHourly.data);
      setBilling(refreshedBilling);
      setCustomerCount(refreshedCustomers.data.length);
      setError("");
      setLastSynced(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch {
      setError("Could not load live zone data. Start JSON Server with npm run server.");
    } finally {
      setLoading(false);
    }
  }, [zoneId, user?.id]);

  useEffect(() => {
    void loadLiveData();
    const interval = window.setInterval(() => void loadLiveData(), 10_000);
    return () => window.clearInterval(interval);
  }, [loadLiveData]);

  const activeMeters = meters.filter((meter) => meter.status === "Active").length;
  const criticalAlerts = alerts.filter((alert) => alert.severity === "Critical").length;
  const averageUsage = readings.length
    ? readings.reduce((sum, item) => sum + item.unitsConsumed, 0) / readings.length
    : 0;
  const chartData = useMemo(() => {
    if (range === "Day") {
      const latestDate = latestReadingDate(hourlyReadings);
      return aggregateDay(hourlyReadings, latestDate ? new Date(`${latestDate}T00:00:00`) : new Date());
    }

    const latestDate = latestReadingDate(readings);
    const anchor = latestDate ? new Date(`${latestDate}T00:00:00`) : new Date();
    if (range === "Month") return aggregateMonth(readings, anchor);
    if (range === "Year") return aggregateYear(readings, anchor);
    return aggregateWeek(readings, anchor);
  }, [hourlyReadings, readings, range]);

  return (
    <div className="zone-page">
      <section className="welcome-panel">
        <div>
          <span className="eyebrow">ZONE OVERVIEW · {zoneName.toUpperCase()}</span>
          <h1>Good morning, Admin <span aria-hidden="true">✦</span></h1>
          <p>Here’s what’s happening across your zone today.</p>
        </div>
        <div className="welcome-date"><span className="welcome-date-icon">◷</span><div><strong>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</strong><small>Last synced {lastSynced || "waiting…"}</small></div></div>
      </section>

      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {loading ? <div className="loading-card">Loading your zone overview…</div> : <>
        <section className="zone-stats-grid" aria-label="Zone statistics">
          <ZoneStatCard title="Active meters" value={activeMeters.toLocaleString()} subtitle={`of ${meters.length} meters in your zone`} icon="◉" tone="blue" />
          <ZoneStatCard title="Average usage" value={`${averageUsage.toFixed(1)} kWh`} subtitle="Average per meter reading" icon="↗" tone="violet" />
          <ZoneStatCard title="Pending alerts" value={alerts.length} subtitle="Open alerts need attention" icon="♧" tone="orange" />
          <ZoneStatCard title="Critical alerts" value={criticalAlerts} subtitle="Require immediate attention" icon="!" tone="orange" />
          <ZoneStatCard title="Customers" value={customerCount.toLocaleString()} subtitle="Registered in this zone" icon="♙" tone="blue" />
          <ZoneStatCard title="Outstanding" value={`₹${(billing?.outstandingBalance ?? 0).toLocaleString("en-IN")}`} subtitle={`${billing?.unpaidBills ?? 0} unpaid bills · ₹${(billing?.paidTotal ?? 0).toLocaleString("en-IN")} paid`} icon="₹" tone="violet" />
        </section>

        <section className="panel chart-panel">
          <div className="panel-heading chart-heading">
            <div><span className="eyebrow">ENERGY PERFORMANCE</span><h2>Zone consumption</h2><p>{range === "Day" ? "Hourly usage · 24 hours" : range === "Week" ? "Daily usage · 7 days" : range === "Month" ? "Weekly usage · 5 weeks" : "Monthly usage · 12 months"}</p></div>
            <div className="segmented-control" aria-label="Chart period">
              {(["Day", "Week", "Month", "Year"] as const).map((item) => <button key={item} type="button" className={range === item ? "selected" : ""} onClick={() => setRange(item)}>{item}</button>)}
            </div>
          </div>
          <ZoneConsumptionChart data={chartData} />
        </section>

        <section className="panel data-panel">
          <div className="panel-heading table-title">
            <div><span className="eyebrow">ZONE BILLING</span><h2>Billing summary</h2></div>
            <div className="billing-summary-total">₹{(billing?.totalBilled ?? 0).toLocaleString("en-IN")} billed · {billing?.paidBills ?? 0} paid · {billing?.unpaidBills ?? 0} unpaid</div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Bill</th><th>Meter</th><th>Period</th><th>Units</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>{billing?.bills.length ? billing.bills.slice(0, 5).map((bill) => <tr key={bill.id}>
                <td><span className="mono-label">{bill.id}</span></td>
                <td>{bill.meterId}</td>
                <td>{bill.month}</td>
                <td>{bill.units.toLocaleString("en-IN")} kWh</td>
                <td><strong className="reading-value">₹{bill.amount.toLocaleString("en-IN")}</strong></td>
                <td><span className={`status-badge ${bill.status.toLowerCase()}`}><i />{bill.status}</span></td>
              </tr>) : <tr><td colSpan={6}><div className="table-empty"><strong>No bills found for this zone</strong><small>Billing records will appear after generation.</small></div></td></tr>}</tbody>
            </table>
          </div>
        </section>

        <section className="quick-actions" aria-label="Quick actions">
          <button className="quick-action primary-action" onClick={() => navigate("/zone/meters", { state: { openAdd: true } })}><span>＋</span><div><strong>Add a meter</strong><small>Register a device in your zone</small></div><b>→</b></button>
          <button className="quick-action" onClick={() => navigate("/zone/reports")}><span className="action-icon violet-icon">▤</span><div><strong>Generate a report</strong><small>Explore usage trends and totals</small></div><b>→</b></button>
        </section>
      </>}
    </div>
  );
}

export default Dashboard;
