
import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useAuth } from "../../auth/context/AuthContext";
import {
  buildMeterStatusRows,
  getUserDailyConsumption,
  type MeterStatusRow,
} from "../services/consumptionService";
import { getLiveReadings } from "../services/DashboardService";
import { getUserMeters } from "../services/userService";
import type { DailyData } from "../types/consumption";

import "./MeterData.css";

const RECORDS_PER_PAGE = 10;

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

// Date-only values (YYYY-MM-DD) show the date; timestamps show date and time
const formatTimestamp = (value: string | null) => {
  if (!value) return "Not available";

  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? formatDate(value)
    : new Date(value).toLocaleString("en-IN");
};

const MeterData = () => {
  // Get the currently logged-in customer
  const { user } = useAuth();
  const userId = user?.id;

  const [readings, setReadings] = useState<DailyData[]>([]);
  const [meterRows, setMeterRows] = useState<MeterStatusRow[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Fetch readings for the logged-in customer
  useEffect(() => {
    let isMounted = true;

    const fetchReadings = async () => {
      if (!userId) {
        setReadings([]);
        setError("Unable to identify the logged-in customer.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const [data, meters, live] = await Promise.all([
          getUserDailyConsumption(userId),
          getUserMeters(userId),
          // Live readings are optional; saved readings are used without them
          getLiveReadings(userId).catch(() => null),
        ]);

        if (isMounted) {
          setReadings(data);
          setMeterRows(buildMeterStatusRows(meters, data, live));
        }
      } catch (err) {
        console.error("Failed to fetch meter readings:", err);

        if (isMounted) {
          setReadings([]);
          setError("Unable to load meter readings. Please try again.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchReadings();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  // Filter readings and display latest records first
  const filteredReadings = useMemo(() => {
    return readings
      .filter((item) => {
        const afterStart = !startDate || item.date >= startDate;
        const beforeEnd = !endDate || item.date <= endDate;

        return afterStart && beforeEnd;
      })
      .sort(
        (a, b) =>
          new Date(b.date).getTime() - new Date(a.date).getTime()
      );
  }, [readings, startDate, endDate]);

  // Summary calculations use all filtered records
  const summary = useMemo(() => {
    const totalUnits = filteredReadings.reduce(
      (total, item) => total + Number(item.units || 0),
      0
    );

    const totalCost = filteredReadings.reduce(
      (total, item) => total + Number(item.cost || 0),
      0
    );

    const highestUsage = filteredReadings.reduce(
      (highest, item) => Math.max(highest, Number(item.units || 0)),
      0
    );

    return {
      totalUnits,
      averageUnits:
        filteredReadings.length > 0
          ? totalUnits / filteredReadings.length
          : 0,
      highestUsage,
      totalCost,
      totalDays: filteredReadings.length,
    };
  }, [filteredReadings]);

  // Chart uses all filtered records
  const chartData = useMemo(
    () =>
      filteredReadings.map((item) => ({
        date: item.date,
        label: new Date(`${item.date}T00:00:00`).toLocaleDateString(
          "en-IN",
          {
            day: "2-digit",
            month: "short",
          }
        ),
        units: Number(item.units || 0),
      })),
    [filteredReadings]
  );

  // Pagination calculations
  const totalPages = Math.ceil(
    filteredReadings.length / RECORDS_PER_PAGE
  );

  const startIndex = (currentPage - 1) * RECORDS_PER_PAGE;

  const paginatedReadings = filteredReadings.slice(
    startIndex,
    startIndex + RECORDS_PER_PAGE
  );

  const firstRecord =
    filteredReadings.length > 0 ? startIndex + 1 : 0;

  const lastRecord = Math.min(
    startIndex + RECORDS_PER_PAGE,
    filteredReadings.length
  );

  // Show a compact range of page numbers
  const pageNumbers = useMemo(() => {
    const pages: number[] = [];

    const start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, currentPage + 2);

    for (let page = start; page <= end; page++) {
      pages.push(page);
    }

    return pages;
  }, [currentPage, totalPages]);

  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  };

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  if (loading) {
    return <div className="meter-loading">Loading meter data...</div>;
  }

  if (error) {
    return <div className="meter-error">{error}</div>;
  }

  return (
    <div className="meter-page">
      <div className="meter-page-header">
        <div>
          <h1>Meter Data</h1>
          <p>
            Monitor your electricity consumption and meter readings.
          </p>
        </div>
      </div>

      {/* My Meters: latest status of each of the customer's meters */}
      <div className="meter-table-card">
        <div className="meter-section-heading">
          <div>
            <h2>My Meters</h2>
            <p>Latest reading and synchronization for each of your meters.</p>
          </div>

          <span className="meter-record-count">
            {meterRows.length} {meterRows.length === 1 ? "meter" : "meters"}
          </span>
        </div>

        <div className="meter-table-wrapper">
          <table className="meter-table">
            <thead>
              <tr>
                <th>Meter Number</th>
                <th>Status</th>
                <th>Latest Reading</th>
                <th>Previous Reading</th>
                <th>Consumption</th>
                <th>Reading Time</th>
                <th>Last Sync</th>
              </tr>
            </thead>

            <tbody>
              {meterRows.length > 0 ? (
                meterRows.map((meter) => (
                  <tr key={meter.meterId}>
                    <td>
                      {meter.meterNumber}
                      <br />
                      <small>{meter.meterId}</small>
                    </td>
                    <td>{meter.status}</td>
                    <td>
                      {meter.latestReading !== null
                        ? `${meter.latestReading.toFixed(2)} kWh`
                        : "—"}
                    </td>
                    <td>
                      {meter.previousReading !== null
                        ? `${meter.previousReading.toFixed(2)} kWh`
                        : "—"}
                    </td>
                    <td>
                      <span className="meter-units">
                        {meter.consumption !== null
                          ? `${meter.consumption.toFixed(2)} kWh`
                          : "—"}
                      </span>
                    </td>
                    <td>{formatTimestamp(meter.readingTimestamp)}</td>
                    <td>{formatTimestamp(meter.lastSynced)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="meter-no-data">
                    No meters are assigned to your account.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="meter-summary-grid">
        <div className="meter-summary-card">
          <div className="meter-card-icon blue">⚡</div>
          <div>
            <p>Total Consumption</p>
            <h2>{summary.totalUnits.toFixed(2)} kWh</h2>
          </div>
        </div>

        <div className="meter-summary-card">
          <div className="meter-card-icon green">📊</div>
          <div>
            <p>Average Daily Usage</p>
            <h2>{summary.averageUnits.toFixed(2)} kWh</h2>
          </div>
        </div>

        <div className="meter-summary-card">
          <div className="meter-card-icon orange">📈</div>
          <div>
            <p>Highest Daily Usage</p>
            <h2>{summary.highestUsage.toFixed(2)} kWh</h2>
          </div>
        </div>

        <div className="meter-summary-card">
          <div className="meter-card-icon purple">₹</div>
          <div>
            <p>Total Consumption Cost</p>
            <h2>₹{summary.totalCost.toFixed(2)}</h2>
          </div>
        </div>
      </div>

      {/* Date Filters */}
      <div className="meter-filter-section">
        <div>
          <h3>Consumption Overview</h3>
          <p>View your usage over a selected date range.</p>
        </div>

        <div className="meter-filter-controls">
          <label>
            From
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
            />
          </label>

          <label>
            To
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
            />
          </label>

          <button type="button" onClick={clearFilters}>
            Clear
          </button>
        </div>
      </div>

      {/* Consumption Chart */}
      <div className="meter-chart-card">
        <div className="meter-section-heading">
          <div>
            <h3>Daily Consumption Trend</h3>
            <p>Electricity usage in kWh</p>
          </div>

          <span className="meter-record-count">
            {filteredReadings.length} readings
          </span>
        </div>

        {chartData.length > 0 ? (
          <div className="meter-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 15, right: 20, left: 5, bottom: 5 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12 }}
                  minTickGap={25}
                />

                <YAxis
                  tick={{ fontSize: 12 }}
                  label={{
                    value: "Units (kWh)",
                    angle: -90,
                    position: "insideLeft",
                    style: { textAnchor: "middle" },
                  }}
                />

                <Tooltip
                  labelFormatter={(label) => `Date: ${label}`}
                  formatter={(value) => [
                    `${Number(value).toFixed(2)} kWh`,
                    "Consumption",
                  ]}
                />

                <Line
                  type="monotone"
                  dataKey="units"
                  name="Consumption"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="meter-empty">
            No consumption records found for this date range.
          </div>
        )}
      </div>

      {/* Daily Readings Table */}
      <div className="meter-table-card">
        <div className="meter-section-heading">
          <div>
            <h3>Daily Meter Readings</h3>
            <p>Detailed information from your electricity meter.</p>
          </div>

          <span className="meter-record-count">
            {filteredReadings.length} records
          </span>
        </div>

        <div className="meter-table-wrapper">
          <table className="meter-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Meter ID</th>
                <th>Meter Reading</th>
                <th>Consumption</th>
                <th>Cost</th>
                <th>Notes</th>
              </tr>
            </thead>

            <tbody>
              {paginatedReadings.length > 0 ? (
                paginatedReadings.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDate(item.date)}</td>
                    <td>{item.meterId}</td>
                    <td>{Number(item.reading).toFixed(2)}</td>
                    <td>
                      <span className="meter-units">
                        {Number(item.units).toFixed(2)} kWh
                      </span>
                    </td>
                    <td>₹{Number(item.cost).toFixed(2)}</td>
                    <td>{item.notes || "—"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="meter-no-data">
                    No meter readings available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 0 && (
          <div className="meter-pagination">
            <div className="meter-pagination-info">
              Showing <strong>{firstRecord}</strong> to{" "}
              <strong>{lastRecord}</strong> of{" "}
              <strong>{filteredReadings.length}</strong> records
            </div>

            <div className="meter-pagination-controls">
              <button
                type="button"
                className="meter-page-button"
                disabled={currentPage === 1}
                onClick={() => goToPage(1)}
                aria-label="First page"
              >
                «
              </button>

              <button
                type="button"
                className="meter-page-button"
                disabled={currentPage === 1}
                onClick={() => goToPage(currentPage - 1)}
              >
                Previous
              </button>

              {pageNumbers[0] > 1 && (
                <>
                  <button
                    type="button"
                    className="meter-page-button"
                    onClick={() => goToPage(1)}
                  >
                    1
                  </button>

                  {pageNumbers[0] > 2 && (
                    <span className="meter-page-dots">...</span>
                  )}
                </>
              )}

              {pageNumbers.map((page) => (
                <button
                  type="button"
                  key={page}
                  className={`meter-page-button ${
                    currentPage === page ? "active" : ""
                  }`}
                  aria-current={
                    currentPage === page ? "page" : undefined
                  }
                  onClick={() => goToPage(page)}
                >
                  {page}
                </button>
              ))}

              {pageNumbers[pageNumbers.length - 1] < totalPages && (
                <>
                  {pageNumbers[pageNumbers.length - 1] <
                    totalPages - 1 && (
                    <span className="meter-page-dots">...</span>
                  )}

                  <button
                    type="button"
                    className="meter-page-button"
                    onClick={() => goToPage(totalPages)}
                  >
                    {totalPages}
                  </button>
                </>
              )}

              <button
                type="button"
                className="meter-page-button"
                disabled={currentPage === totalPages}
                onClick={() => goToPage(currentPage + 1)}
              >
                Next
              </button>

              <button
                type="button"
                className="meter-page-button"
                disabled={currentPage === totalPages}
                onClick={() => goToPage(totalPages)}
                aria-label="Last page"
              >
                »
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MeterData;
