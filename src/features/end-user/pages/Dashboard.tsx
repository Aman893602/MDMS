
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import { useAuth } from "../../auth/context/AuthContext";

import {
  getDashboardData,
  type DashboardData,
} from "../services/DashboardService";

import type {
  DashboardPayment,
  ChartPoint,
} from "../types/dashboard";

import "./Dashboard.css";

type Range = "Day" | "Week" | "Month" | "Year";

// Live synchronization: refresh the dashboard about every 10 seconds
const POLL_INTERVAL_MS = 10_000;

function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const userId = user?.id;

  const [data, setData] = useState<DashboardData | null>(null);
  const [range, setRange] = useState<Range>("Month");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);

  // Load dashboard data for the logged-in customer, then keep it in sync.
  // A setTimeout chain schedules the next request only after the previous one
  // finishes, so requests never overlap; cleanup cancels the timer and any
  // in-flight request when the page unmounts or the customer changes.
  useEffect(() => {
    let isMounted = true;
    let inFlight = false;
    let hasData = false;
    let timer: number | undefined;
    let controller: AbortController | null = null;

    const loadDashboard = async (initial: boolean) => {
      if (!userId) {
        setData(null);
        setError("Unable to identify the logged-in customer.");
        setLoading(false);
        return;
      }

      if (inFlight || !isMounted) return;

      inFlight = true;
      controller = new AbortController();

      try {
        const result = await getDashboardData(userId, {
          signal: controller.signal,
        });

        if (isMounted) {
          hasData = true;
          setData(result);
          setError("");
          setLastSyncAt(new Date());
          setSyncFailed(false);
        }
      } catch (err) {
        if (!isMounted || axios.isCancel(err)) return;

        console.error("Dashboard loading failed:", err);

        if (hasData) {
          // Keep showing the last successful data and retry on the next poll
          setSyncFailed(true);
        } else {
          setError(
            "Unable to load dashboard. Check JSON Server and your data."
          );
        }
      } finally {
        inFlight = false;
        controller = null;

        if (isMounted) {
          if (initial) {
            setLoading(false);
          }

          timer = window.setTimeout(
            () => void loadDashboard(false),
            POLL_INTERVAL_MS
          );
        }
      }
    };

    loadDashboard(true);

    return () => {
      isMounted = false;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [userId]);

  // Never render data that belongs to a different customer session
  if (loading || (data && data.user.id !== userId)) {
    return (
      <div className="dashboard-loading">
        Loading your dashboard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="dashboard-error">
        {error || "No dashboard data found."}
      </div>
    );
  }

  // Current month
  const currentMonth = new Date().toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });

  // Find current month's bill
  const currentBill = data.bills.find(
    (bill) =>
      bill.month.toLowerCase() === currentMonth.toLowerCase()
  );

  // Monthly consumption
  const monthlyConsumption = data.chart.monthly.reduce(
    (total, item) => total + item.units,
    0
  );

  // Previous month's consumption
  const yearlyData = data.chart.yearly;

  const previousMonthConsumption =
    yearlyData.length > 1
      ? yearlyData[yearlyData.length - 2].units
      : 0;

  // Consumption percentage change
  const consumptionChange =
    previousMonthConsumption > 0
      ? ((monthlyConsumption - previousMonthConsumption) /
          previousMonthConsumption) *
        100
      : 0;

  // Chart data according to selected range
  const chartData: ChartPoint[] =
    data.chart[
      range === "Day"
        ? "hourly"
        : range === "Week"
          ? "weekly"
          : range === "Month"
            ? "monthly"
            : "yearly"
    ];

  // Latest available daily reading, totalled across all the customer's meters
  const latestReading = data.latestDailyTotal;

  // Average daily usage over the displayed weekly period
  const averageDailyUsage =
    data.chart.weekly.length > 0
      ? data.chart.weekly.reduce(
          (total, item) => total + item.units,
          0
        ) / data.chart.weekly.length
      : 0;

  // Today's date
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // Last meter synchronization (latest reading received from the meters)
  const lastSyncedValue =
    data.lastSynced || data.meter?.lastReadingDate;

  const lastSynced = lastSyncedValue
    ? new Date(lastSyncedValue).toLocaleString("en-IN")
    : "Not available";

  // Last successful dashboard synchronization
  const dataSync = lastSyncAt
    ? `${lastSyncAt.toLocaleString("en-IN")}${
        syncFailed ? " (retrying…)" : ""
      }`
    : "Not available";

  // Meter status across all the customer's meters (from the meters records)
  const activeMeterCount = data.meters.filter(
    (meter) => meter.status?.toLowerCase() === "active"
  ).length;

  const meterActive =
    data.meters.length > 0 && activeMeterCount === data.meters.length;

  const meterStatusText =
    data.meters.length > 0
      ? data.meters
          .map((meter) => `${meter.meterNumber}: ${meter.status ?? "Unknown"}`)
          .join(", ")
      : "Unknown";

  // Open alerts for the customer's meters
  const openAlerts = data.openAlerts ?? [];
  const latestAlert = openAlerts[0];

  // Currency formatter
  const formatCurrency = (amount: number) =>
    `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  // 1. Current Consumption
  const currentConsumption = latestReading;

  // 2. This Month's Bill
  const monthlyBill = currentBill;

  // 3. Outstanding Balance
  const outstandingBalance = data.bills
    .filter(
      (bill) =>
        bill.status === "Pending" ||
        bill.status === "Overdue"
    )
    .reduce(
      (total, bill) => total + bill.amount,
      0
    );

  // 4. Last Payment
  const lastPayment: DashboardPayment | null =
    data.payments.length > 0
      ? data.payments[0]
      : null;

  return (
    <div className="dashboard">

      {/* Welcome Banner */}
      <section className="welcome-banner">
        <div className="welcome-copy">
          <h1>Welcome, {data.user.name} 👋</h1>

          <p>
            Manage your electricity usage, bills and meter details
            in one place.
          </p>

          <span className="welcome-date">
            {today} · {data.zone.name}
          </span>
        </div>

        <div className="welcome-art" aria-hidden="true">
          <span className="art-sun">☀</span>
          <span className="art-turbine">♧</span>
          <span className="art-house">⌂</span>
          <span className="art-solar">▦ ▦ ▦</span>
        </div>
      </section>

      {/* Four Summary Cards */}
      <section className="summary-grid">

        {/* Card 1: Current Consumption */}
        <article className="summary-card consumption-card">
          <div className="summary-icon green-icon">
            ⚡
          </div>

          <div className="summary-content">
            <h3>Current Consumption</h3>

            <strong>
              {currentConsumption !== null
                ? currentConsumption.toFixed(1)
                : "Not available"}

              {currentConsumption !== null && (
                <small> kWh</small>
              )}
            </strong>

            <p>Latest available daily reading</p>
          </div>
        </article>

        {/* Card 2: This Month's Bill */}
        <article
          className="summary-card bill-card clickable-card"
          onClick={() => navigate("/user/bills")}
        >
          <div className="summary-icon blue-icon">
            ₹
          </div>

          <div className="summary-content">
            <h3>This Month's Bill</h3>

            <strong>
              {monthlyBill
                ? formatCurrency(monthlyBill.amount)
                : "Not available"}
            </strong>

            <p>
              {monthlyBill
                ? `Due on ${new Date(
                    monthlyBill.dueDate
                  ).toLocaleDateString("en-IN")}`
                : `No bill generated for ${currentMonth}`}
            </p>
          </div>

          <span className="card-arrow">›</span>
        </article>

        {/* Card 3: Outstanding Balance */}
        <article
          className="summary-card meter-card clickable-card"
          onClick={() => navigate("/user/bills")}
        >
          <div className="summary-icon orange-icon">
            ◈
          </div>

          <div className="summary-content">
            <h3>Outstanding Balance</h3>

            <strong>
              {formatCurrency(outstandingBalance)}
            </strong>

            <p>
              Total pending and overdue bills
            </p>
          </div>

          <span className="card-arrow">›</span>
        </article>

        {/* Card 4: Last Payment */}
        <article className="summary-card alerts-card">
          <div className="summary-icon green-icon">
            ✓
          </div>

          <div className="summary-content">
            <h3>Last Payment</h3>

            <strong>
              {lastPayment
                ? formatCurrency(lastPayment.amount)
                : "Not available"}
            </strong>

            <p>
              {lastPayment
                ? `Paid on ${new Date(
                    lastPayment.paidOn
                  ).toLocaleDateString("en-IN")}`
                : "No successful payment recorded"}
            </p>
          </div>
        </article>

      </section>

      {/* Electricity Consumption & Meter Health */}
      <section className="dashboard-middle">

        {/* Electricity Consumption Chart */}
        <article className="panel consumption-panel">

          <div className="panel-heading">
            <h2>
              <span>▦</span> Electricity Consumption
            </h2>

            <div className="range-tabs">
              {(["Day", "Week", "Month", "Year"] as Range[]).map(
                (item) => (
                  <button
                    key={item}
                    className={range === item ? "selected" : ""}
                    onClick={() => setRange(item)}
                  >
                    {item}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="consumption-chart">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{
                    top: 15,
                    right: 12,
                    left: 0,
                    bottom: 5,
                  }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e9eef2"
                  />

                  <XAxis
                    dataKey="label"
                    tick={{
                      fill: "#475569",
                      fontSize: 12,
                    }}
                    axisLine={{
                      stroke: "#b9c5d0",
                    }}
                    tickLine={false}
                  />

                  <YAxis
                    tick={{
                      fill: "#475569",
                      fontSize: 12,
                    }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <Tooltip
                    formatter={(value) => [
                      `${value} kWh`,
                      "Consumption",
                    ]}
                  />

                  <Bar
                    dataKey="units"
                    fill="#65b9f4"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={34}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="chart-empty">
                {range === "Day"
                  ? "Hourly consumption data is not available."
                  : "No consumption data available."}
              </div>
            )}
          </div>

        </article>

        {/* Meter Health */}
        <article className="panel meter-health-panel">

          <div className="panel-heading">
            <h2>
              <span>⚙</span> Meter Health
            </h2>
          </div>

          <div className="meter-health-content">

            <div className="health-ring">
              <div className="health-ring-inner">
                <strong>
                  {data.meters.length > 0
                    ? `${activeMeterCount}/${data.meters.length}`
                    : "—"}
                </strong>

                <span>
                  {data.meters.length > 0
                    ? meterActive
                      ? "Meters active"
                      : "Check meter"
                    : "Unavailable"}
                </span>
              </div>
            </div>

            <div className="health-checks">
              <p>
                <span>✓</span> Communication:{" "}
                {data.liveFeed
                  ? "Live"
                  : data.meter
                    ? "Available"
                    : "Unknown"}
              </p>

              <p>
                <span>✓</span> Data Sync: {dataSync}
              </p>

              <p>
                <span>✓</span> Meter Status: {meterStatusText}
              </p>

              <p>
                <span>✓</span> Last Update: {lastSynced}
              </p>

              <p>
                <span>{openAlerts.length > 0 ? "!" : "✓"}</span> Active Alerts:{" "}
                {data.openAlerts === null
                  ? "Not available"
                  : openAlerts.length > 0
                    ? `${openAlerts.length} · ${latestAlert.title}`
                    : "None"}
              </p>
            </div>

          </div>
        </article>

      </section>

      {/* Energy Insights & Quick Actions */}
      <section className="dashboard-bottom">

        {/* Energy Insights */}
        <article className="panel insights-panel">

          <div className="panel-heading">
            <h2>
              <span>♧</span> Energy Insights
            </h2>
          </div>

          <div className="insights-grid">

            <div className="insight-item">
              <span className="insight-icon">↗</span>

              <div>
                <strong>
                  {consumptionChange >= 0 ? "+" : ""}
                  {consumptionChange.toFixed(1)}%
                </strong>

                <p>Change from last month</p>
              </div>
            </div>

            <div className="insight-item">
              <span className="insight-icon">▥</span>

              <div>
                <strong>
                  {averageDailyUsage.toFixed(1)} kWh
                </strong>

                <p>Average daily usage (last 7 days)</p>
              </div>
            </div>

            <div className="insight-item">
              <span className="insight-icon">⚡</span>

              <div>
                <strong>
                  {latestReading !== null
                    ? `${latestReading.toFixed(1)} kWh`
                    : "Not available"}
                </strong>

                <p>Latest daily reading</p>
              </div>
            </div>

          </div>
        </article>

        {/* Quick Actions */}
        <article className="panel quick-actions-panel">

          <div className="panel-heading">
            <h2>
              <span>⚡</span> Quick Actions
            </h2>
          </div>

          <div className="quick-actions-grid">

            <button onClick={() => navigate("/user/bills")}>
              <span className="action-icon blue-action">
                ▣
              </span>

              <strong>Pay Bill</strong>
            </button>

            <button onClick={() => navigate("/user/bills")}>
              <span className="action-icon green-action">
                ▤
              </span>

              <strong>Bill History</strong>
            </button>

            <button onClick={() => navigate("/user/meter-data")}>
              <span className="action-icon green-action">
                ▥
              </span>

              <strong>View Usage</strong>
            </button>

            <button onClick={() => navigate("/user/alerts")}>
              <span className="action-icon green-action">
                ⚙
              </span>

              <strong>
                Notifications
                {data.unreadNotifications
                  ? ` (${data.unreadNotifications} unread)`
                  : ""}
              </strong>
            </button>

          </div>
        </article>

      </section>

    </div>
  );
}

export default Dashboard;
