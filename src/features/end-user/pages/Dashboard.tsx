
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import { getDashboardData } from "../services/DashboardService";
import type {
  DashboardUser,
  DashboardZone,
  DashboardMeter,
  DashboardBill,
  DashboardPayment,
  DashboardChartData,
  ChartPoint,
} from "../types/dashboard";

import "./Dashboard.css";

type Range = "Day" | "Week" | "Month" | "Year";

interface DashboardData {
  user: DashboardUser;
  zone: DashboardZone;
  meter: DashboardMeter | null;
  bills: DashboardBill[];
  payments: DashboardPayment[];
  chart: DashboardChartData;
}

function Dashboard() {
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardData | null>(null);
  const [range, setRange] = useState<Range>("Month");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const userId = "C001";

  // Load dashboard data
  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setLoading(true);

        const result = await getDashboardData(userId);
        setData(result);
      } catch (err) {
        console.error("Dashboard loading failed:", err);
        setError(
          "Unable to load dashboard. Check JSON Server and your data."
        );
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, []);

  if (loading) {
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
  const monthlyData = data.chart.monthly;

  const monthlyConsumption =
    monthlyData.length > 0
      ? monthlyData[monthlyData.length - 1].units
      : 0;

  const previousMonthConsumption =
    monthlyData.length > 1
      ? monthlyData[monthlyData.length - 2].units
      : 0;

  // Consumption percentage change
  const consumptionChange =
    previousMonthConsumption > 0
      ? ((monthlyConsumption - previousMonthConsumption) /
          previousMonthConsumption) *
        100
      : 0;

  // Chart data according to selected range
  const chartData: ChartPoint[] = data.chart[
    range === "Day"
      ? "hourly"
      : range === "Week"
        ? "weekly"
        : range === "Month"
          ? "monthly"
          : "yearly"
  ];

  // Latest available hourly consumption
  const latestReading =
    data.chart.hourly.length > 0
      ? data.chart.hourly[data.chart.hourly.length - 1].units
      : null;

  // Average weekly usage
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

  // Last meter synchronization
  const lastSynced = data.meter?.lastSynced
    ? new Date(data.meter.lastSynced).toLocaleString("en-IN")
    : "Not available";

  // Meter status
  const meterActive =
    data.meter?.status?.toLowerCase() === "active";

  // Currency formatter
  const formatCurrency = (amount: number) =>
    `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  // ==================================================
  // OFFICIAL PHASE 1 STATCARD CALCULATIONS
  // ==================================================

  // 1. Current Consumption
  // Uses the latest available hourly chart reading.

  const currentConsumption = latestReading;

  // 2. This Month's Bill
  // Uses the current month's generated bill.

  const monthlyBill = currentBill;

  // 3. Outstanding Balance
  // Includes Pending and Overdue bills only.
  // Paid bills are excluded.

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
  // dashboardService already sorts successful payments
  // by paidOn in descending order.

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

      {/* =========================================
          OFFICIAL PHASE 1 - FOUR STATCARDS
      ========================================== */}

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

            <p>Latest available hourly reading</p>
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

      {/* =========================================
          ELECTRICITY CONSUMPTION & METER HEALTH
      ========================================== */}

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
                No consumption data available.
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
                  {data.meter
                    ? meterActive
                      ? "98%"
                      : "—"
                    : "—"}
                </strong>

                <span>
                  {data.meter
                    ? meterActive
                      ? "Healthy"
                      : "Check meter"
                    : "Unavailable"}
                </span>
              </div>
            </div>

            <div className="health-checks">
              <p>
                <span>✓</span> Communication:{" "}
                {data.meter ? "Available" : "Unknown"}
              </p>

              <p>
                <span>✓</span> Data Sync: {lastSynced}
              </p>

              <p>
                <span>✓</span> Meter Status:{" "}
                {data.meter?.status ?? "Unknown"}
              </p>

              <p>
                <span>✓</span> Last Update: {lastSynced}
              </p>
            </div>

          </div>
        </article>

      </section>

      {/* =========================================
          ENERGY INSIGHTS & QUICK ACTIONS
      ========================================== */}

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

                <p>Average weekly usage</p>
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

                <p>Latest hourly reading</p>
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

              <strong>Notifications</strong>
            </button>

          </div>
        </article>

      </section>

    </div>
  );
}

export default Dashboard;
