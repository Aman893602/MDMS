
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

import { getUserBills } from "../services/billService";
import type { Bill } from "../services/billService";
import "./Bills.css";

type FilterStatus = "All" | "Pending" | "Paid" | "Overdue";

const STATUS_COLORS: Record<string, string> = {
  Paid: "#16a34a",
  Pending: "#e9a126",
  Overdue: "#dc4545",
};

const formatCurrency = (amount: number) =>
  `₹${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function Bills() {
  const navigate = useNavigate();

  const [bills, setBills] = useState<Bill[]>([]);
  const [filter, setFilter] = useState<FilterStatus>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const pageSize = 5;

  // Fetch bills from JSON Server
  useEffect(() => {
    let isMounted = true;

    const fetchBills = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getUserBills("C001");

        const sortedBills = [...data].sort(
          (a, b) =>
            new Date(b.dueDate).getTime() -
            new Date(a.dueDate).getTime()
        );

        if (isMounted) {
          setBills(sortedBills);
        }
      } catch (err) {
        console.error("Failed to fetch bills:", err);

        if (isMounted) {
          setError("Unable to load bills. Please check JSON Server.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchBills();

    return () => {
      isMounted = false;
    };
  }, []);

  // Filter bills
  const filteredBills = useMemo(() => {
    if (filter === "All") return bills;

    return bills.filter((bill) => bill.status === filter);
  }, [bills, filter]);

  // Pagination
  const totalPages = Math.max(
    1,
    Math.ceil(filteredBills.length / pageSize)
  );

  const paginatedBills = filteredBills.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // Summary counts
  const counts = useMemo(
    () => ({
      All: bills.length,
      Pending: bills.filter((b) => b.status === "Pending").length,
      Paid: bills.filter((b) => b.status === "Paid").length,
      Overdue: bills.filter((b) => b.status === "Overdue").length,
    }),
    [bills]
  );

  // 1. Bill Status Doughnut Chart Data
  const statusChartData = useMemo(() => {
    return (["Paid", "Pending", "Overdue"] as const)
      .map((status) => {
        const matchingBills = bills.filter(
          (bill) => bill.status === status
        );

        return {
          name: status,
          count: matchingBills.length,
          amount: matchingBills.reduce(
            (total, bill) => total + Number(bill.amount || 0),
            0
          ),
        };
      })
      .filter((item) => item.count > 0);
  }, [bills]);

  // 2. Monthly Bill Trend Data
  const monthlyChartData = useMemo(() => {
    const groupedBills = new Map<string, number>();

    bills.forEach((bill) => {
      groupedBills.set(
        bill.month,
        (groupedBills.get(bill.month) || 0) +
          Number(bill.amount || 0)
      );
    });

    return Array.from(groupedBills.entries())
      .map(([month, amount]) => ({
        month,
        amount,
        sortDate: new Date(`${month} 1`).getTime(),
      }))
      .sort((a, b) => a.sortDate - b.sortDate)
      .map(({ month, amount }) => ({
        month: month.split(" ")[0].slice(0, 3),
        amount,
      }));
  }, [bills]);

  // Highest Bill Calculation
  const highestBill = useMemo(() => {
    if (monthlyChartData.length === 0) return null;

    return monthlyChartData.reduce((highest, current) =>
      current.amount > highest.amount ? current : highest
    );
  }, [monthlyChartData]);

  // 3. Upcoming Payment Reminder
  // Only future-due Pending bills are eligible.
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const upcomingBill = useMemo(() => {
    const pendingBills = bills
      .filter((bill) => {
        const dueDate = new Date(`${bill.dueDate}T00:00:00`);

        return (
          bill.status === "Pending" &&
          dueDate >= today
        );
      })
      .sort(
        (a, b) =>
          new Date(`${a.dueDate}T00:00:00`).getTime() -
          new Date(`${b.dueDate}T00:00:00`).getTime()
      );

    return pendingBills[0] || null;
  }, [bills, today.toDateString()]);

  // Calculate days remaining
  const daysRemaining = upcomingBill
    ? Math.round(
        (
          new Date(`${upcomingBill.dueDate}T00:00:00`).getTime() -
          today.getTime()
        ) /
          (1000 * 60 * 60 * 24)
      )
    : null;

  // Handle Filter
  const handleFilter = (status: FilterStatus) => {
    setFilter(status);
    setCurrentPage(1);
  };

  return (
    <div className="bills-page">
      {/* Page Heading */}
      <div className="bills-heading">
        <div>
          <h1>My Bills</h1>
          <p>View and manage your electricity bills and payments.</p>
        </div>

        <div className="bill-count">
          <span>📄</span>
          <div>
            <strong>{bills.length}</strong>
            <small>Total Bills</small>
          </div>
        </div>
      </div>

      {/* Notice */}
      <div className="bill-notice">
        <span>ℹ</span>
        All bills are generated on the 1st of every month.
      </div>

      {loading ? (
        <div className="bills-message">Loading your bills...</div>
      ) : error ? (
        <div className="bills-message error-message">{error}</div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="bill-summary">
            <div className="bill-summary-card">
              <span>Total Bills</span>
              <strong>{counts.All}</strong>
            </div>

            <div className="bill-summary-card pending-summary">
              <span>Pending</span>
              <strong>{counts.Pending}</strong>
            </div>

            <div className="bill-summary-card paid-summary">
              <span>Paid</span>
              <strong>{counts.Paid}</strong>
            </div>

            <div className="bill-summary-card overdue-summary">
              <span>Overdue</span>
              <strong>{counts.Overdue}</strong>
            </div>
          </div>

          {/* Upcoming Payment Reminder */}
          <section className="upcoming-payment-card">
            <div className="upcoming-payment-icon">₹</div>

            <div className="upcoming-payment-content">
              <span className="upcoming-label">
                UPCOMING PAYMENT REMINDER
              </span>

              {upcomingBill ? (
                <>
                  <h2>{formatCurrency(upcomingBill.amount)}</h2>

                  <p>
                    {upcomingBill.month} · Due{" "}
                    {formatDate(upcomingBill.dueDate)}
                  </p>
                </>
              ) : (
                <>
                  <h2>No Upcoming Payments</h2>
                  <p>
                    You currently have no future pending bills.
                  </p>
                </>
              )}
            </div>

            {upcomingBill && (
              <div className="upcoming-payment-status">
                <span className="bill-status pending">
                  Pending
                </span>

                <strong>
                  {daysRemaining === 0
                    ? "Due today"
                    : `${daysRemaining} days remaining`}
                </strong>
              </div>
            )}
          </section>

          {/* Analytics Charts */}
          <div className="bill-analytics-grid">

            {/* Bill Status Doughnut Chart */}
            <section className="bill-chart-card">
              <div className="bill-chart-header">
                <div>
                  <h2>Bill Status Distribution</h2>
                  <p>Overview of your billing status</p>
                </div>

                <span className="chart-icon green-chart-icon">
                  ◉
                </span>
              </div>

              {statusChartData.length > 0 ? (
                <>
                  <div className="bill-donut-wrapper">
                    <ResponsiveContainer width="100%" height={250}>
                      <PieChart>
                        <Pie
                          data={statusChartData}
                          dataKey="amount"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={65}
                          outerRadius={95}
                          paddingAngle={4}
                        >
                          {statusChartData.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={STATUS_COLORS[entry.name]}
                            />
                          ))}
                        </Pie>

                        <Tooltip
                          formatter={(value, _name, item) => [
                            formatCurrency(Number(value)),
                            `${item.payload.name} (${item.payload.count} bills)`,
                          ]}
                        />

                        <Legend verticalAlign="bottom" />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="chart-total">
                    <span>Total Billed Amount</span>

                    <strong>
                      {formatCurrency(
                        bills.reduce(
                          (total, bill) =>
                            total + Number(bill.amount || 0),
                          0
                        )
                      )}
                    </strong>
                  </div>
                </>
              ) : (
                <div className="chart-empty">
                  No bill data available for the chart.
                </div>
              )}
            </section>

            {/* Monthly Bill Trend */}
            <section className="bill-chart-card">
              <div className="bill-chart-header">
                <div>
                  <h2>Monthly Bill Trend</h2>
                  <p>Electricity expenses by billing month</p>
                </div>

                <span className="chart-icon blue-chart-icon">
                  ↗
                </span>
              </div>

              {monthlyChartData.length > 0 ? (
                <>
                  <div className="bill-bar-wrapper">
                    <ResponsiveContainer width="100%" height={270}>
                      <LineChart
                        data={monthlyChartData}
                        margin={{
                          top: 15,
                          right: 15,
                          left: 10,
                          bottom: 15,
                        }}
                      >
                        <CartesianGrid
                          stroke="#c9ced1"
                          strokeDasharray="0"
                          vertical={true}
                        />

                        <XAxis
                          dataKey="month"
                          tick={{
                            fill: "#45566b",
                            fontSize: 11,
                          }}
                          angle={-45}
                          textAnchor="end"
                          height={55}
                          interval={0}
                          axisLine={{
                            stroke: "#555555",
                            strokeWidth: 2,
                          }}
                          tickLine={false}
                        />

                        <YAxis
                          tick={{
                            fill: "#45566b",
                            fontSize: 11,
                          }}
                          tickFormatter={(value) =>
                            `₹${Number(value).toLocaleString("en-IN")}`
                          }
                          axisLine={{
                            stroke: "#555555",
                            strokeWidth: 2,
                          }}
                          tickLine={false}
                        />

                        <Tooltip
                          formatter={(value) => [
                            formatCurrency(Number(value)),
                            "Bill Amount",
                          ]}
                          contentStyle={{
                            borderRadius: "10px",
                            border: "1px solid #e2eaf0",
                          }}
                        />

                        <Line
                          type="linear"
                          dataKey="amount"
                          name="Bill Amount"
                          stroke="#4bb7c1"
                          strokeWidth={4}
                          dot={{
                            r: 5,
                            fill: "#ffffff",
                            stroke: "#4bb7c1",
                            strokeWidth: 4,
                          }}
                          activeDot={{
                            r: 7,
                            fill: "#4bb7c1",
                            stroke: "#ffffff",
                            strokeWidth: 2,
                          }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>

                  {highestBill && (
                    <div className="highest-bill-note">
                      <span>↗</span>
                      Highest bill: <strong>{highestBill.month}</strong>
                      {" · "}
                      <strong>
                        {formatCurrency(highestBill.amount)}
                      </strong>
                    </div>
                  )}
                </>
              ) : (
                <div className="chart-empty">
                  No monthly billing data available.
                </div>
              )}
            </section>
          </div>

          {/* Bills History Table */}
          <section className="bills-table-card">
            <div className="bills-table-header">
              <div>
                <h2>Bills & Payments</h2>
                <p>Your complete billing history</p>
              </div>
            </div>

            {/* Bill Filters */}
            <div className="bill-filters">
              {(
                ["All", "Pending", "Paid", "Overdue"] as FilterStatus[]
              ).map((status) => (
                <button
                  key={status}
                  className={`bill-filter ${
                    filter === status ? "active" : ""
                  }`}
                  onClick={() => handleFilter(status)}
                >
                  {status}
                  <span>{counts[status]}</span>
                </button>
              ))}
            </div>

            {/* Bills Table */}
            <div className="table-scroll">
              <table className="bills-table">
                <thead>
                  <tr>
                    <th>Billing Month</th>
                    <th>Bill ID</th>
                    <th>Amount</th>
                    <th>Due Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedBills.length > 0 ? (
                    paginatedBills.map((bill) => (
                      <tr key={bill.id}>
                        <td>
                          <strong>{bill.month}</strong>
                        </td>

                        <td>{bill.id}</td>

                        <td className="bill-amount">
                          {formatCurrency(bill.amount)}
                        </td>

                        <td>{formatDate(bill.dueDate)}</td>

                        <td>
                          <span
                            className={`bill-status ${bill.status.toLowerCase()}`}
                          >
                            {bill.status}
                          </span>
                        </td>

                        <td>
                          <button
                            className="view-bill-button"
                            onClick={() =>
                              navigate(`/user/bills/${bill.id}`)
                            }
                          >
                            View Details →
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="empty-bills">
                        No {filter === "All" ? "" : filter.toLowerCase() + " "}
                        bills found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="bills-pagination">
              <span>
                Showing{" "}
                {filteredBills.length === 0
                  ? 0
                  : (currentPage - 1) * pageSize + 1}{" "}
                to{" "}
                {Math.min(
                  currentPage * pageSize,
                  filteredBills.length
                )}{" "}
                of {filteredBills.length} bills
              </span>

              <div>
                <button
                  disabled={currentPage === 1}
                  onClick={() =>
                    setCurrentPage((page) => page - 1)
                  }
                >
                  Previous
                </button>

                <span className="page-number">
                  {currentPage} / {totalPages}
                </span>

                <button
                  disabled={currentPage >= totalPages}
                  onClick={() =>
                    setCurrentPage((page) => page + 1)
                  }
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default Bills;
