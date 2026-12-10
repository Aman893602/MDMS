
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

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

import { useAuth } from "../../auth/context/AuthContext";
import {
  getUserBills,
  getUserBillsPage,
} from "../services/billService";
import type {
  Bill,
  PaginatedBills,
} from "../services/billService";
import {
  LEGACY_TARIFF_NOTE,
  formatCharge,
  getBillCharges,
} from "../services/billCharges";
import { getUserMeters } from "../services/userService";

import "./Bills.css";

type FilterStatus = "All" | "Pending" | "Paid" | "Overdue";
type SortBy = "dueDate" | "amount";
type SortOrder = "asc" | "desc";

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
  const [searchParams, setSearchParams] = useSearchParams();

  const { user } = useAuth();
  const customerId = user?.id;

  // Complete bill collection for analytics
  const [bills, setBills] = useState<Bill[]>([]);

  // Meter numbers of the customer's meters, by meter ID
  const [meterNumbers, setMeterNumbers] = useState<Record<string, string>>({});

  // Server-paginated bills for history table
  const [pageData, setPageData] = useState<PaginatedBills | null>(null);

  const [filter, setFilter] = useState<FilterStatus>(
    (searchParams.get("status") as FilterStatus) || "All"
  );

  const [currentPage, setCurrentPage] = useState(
    Math.max(1, Number(searchParams.get("page")) || 1)
  );

  const [search, setSearch] = useState(
    searchParams.get("search") || ""
  );

  const [searchInput, setSearchInput] = useState(
    searchParams.get("search") || ""
  );

  const [sortBy, setSortBy] = useState<SortBy>(
    (searchParams.get("sortBy") as SortBy) || "dueDate"
  );

  const [sortOrder, setSortOrder] = useState<SortOrder>(
    (searchParams.get("sortOrder") as SortOrder) || "desc"
  );

  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(true);
  const [error, setError] = useState("");

  const pageSize = 5;

  // Fetch ALL customer bills for charts and summary cards
  useEffect(() => {
    let isMounted = true;

    const fetchAllBills = async () => {
      if (!customerId) {
        setBills([]);
        setError("Unable to identify the logged-in customer.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const [data, meters] = await Promise.all([
          getUserBills(customerId),
          // Meter numbers are supplementary; bills still load without them
          getUserMeters(customerId).catch(() => []),
        ]);

        const sortedBills = [...data].sort(
          (a, b) =>
            new Date(b.dueDate).getTime() -
            new Date(a.dueDate).getTime()
        );

        if (isMounted) {
          setBills(sortedBills);
          setMeterNumbers(
            Object.fromEntries(
              meters.map((meter) => [meter.id, meter.meterNumber])
            )
          );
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

    fetchAllBills();

    return () => {
      isMounted = false;
    };
  }, [customerId]);

  // Fetch paginated, filtered and sorted bills from API
  useEffect(() => {
    let isMounted = true;

    const fetchBillsPage = async () => {
      if (!customerId) return;

      try {
        setTableLoading(true);

        const result = await getUserBillsPage({
          userId: customerId,
          page: currentPage,
          limit: pageSize,
          status: filter,
          search,
          sortBy,
          sortOrder,
        });

        if (isMounted) {
          setPageData(result);
        }
      } catch (err) {
        console.error("Failed to fetch paginated bills:", err);

        if (isMounted) {
          setPageData(null);
          setError("Unable to load bill history. Please try again.");
        }
      } finally {
        if (isMounted) {
          setTableLoading(false);
        }
      }
    };

    fetchBillsPage();

    return () => {
      isMounted = false;
    };
  }, [
    customerId,
    currentPage,
    filter,
    search,
    sortBy,
    sortOrder,
  ]);

  // Keep search, filters, sorting and pagination in the URL
  useEffect(() => {
    const params = new URLSearchParams();

    if (filter !== "All") params.set("status", filter);
    if (search) params.set("search", search);
    if (sortBy !== "dueDate") params.set("sortBy", sortBy);
    if (sortOrder !== "desc") params.set("sortOrder", sortOrder);
    if (currentPage > 1) params.set("page", String(currentPage));

    if (params.toString() !== searchParams.toString()) {
      setSearchParams(params, { replace: true });
    }
  }, [
    filter,
    search,
    sortBy,
    sortOrder,
    currentPage,
    searchParams,
    setSearchParams,
  ]);

  // Summary counts - based on all customer bills
  const counts = useMemo(
    () => ({
      All: bills.length,
      Pending: bills.filter((b) => b.status === "Pending").length,
      Paid: bills.filter((b) => b.status === "Paid").length,
      Overdue: bills.filter((b) => b.status === "Overdue").length,
    }),
    [bills]
  );

  // Bill Status Doughnut Chart Data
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

  // Monthly Bill Trend Data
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

  // Upcoming Payment Reminder
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayTime = today.getTime();

  const upcomingBill =
    bills
      .filter((bill) => {
        const dueDate = new Date(`${bill.dueDate}T00:00:00`);

        return bill.status === "Pending" && dueDate.getTime() >= todayTime;
      })
      .sort(
        (a, b) =>
          new Date(`${a.dueDate}T00:00:00`).getTime() -
          new Date(`${b.dueDate}T00:00:00`).getTime()
      )[0] ?? null;

  const daysRemaining = upcomingBill
    ? Math.round(
        (
          new Date(`${upcomingBill.dueDate}T00:00:00`).getTime() -
          today.getTime()
        ) /
          (1000 * 60 * 60 * 24)
      )
    : null;

  // Search submission
  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCurrentPage(1);
    setSearch(searchInput.trim());
  };

  // Clear search
  const handleClearSearch = () => {
    setSearchInput("");
    setSearch("");
    setCurrentPage(1);
  };

  // Status filter
  const handleFilter = (status: FilterStatus) => {
    setFilter(status);
    setCurrentPage(1);
  };

  // Sorting
  const handleSortBy = (value: SortBy) => {
    setSortBy(value);
    setCurrentPage(1);
  };

  const toggleSortOrder = () => {
    setSortOrder((previous) =>
      previous === "asc" ? "desc" : "asc"
    );
    setCurrentPage(1);
  };

  // Pagination information returned by JSON Server
  const totalItems = pageData?.items ?? 0;
  const totalPages = Math.max(1, pageData?.pages ?? 1);
  const paginatedBills = pageData?.data ?? [];

  const startItem =
    totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;

  const endItem = Math.min(
    currentPage * pageSize,
    totalItems
  );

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
      ) : error && bills.length === 0 ? (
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
                <span className="bill-status pending">Pending</span>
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

                <span className="chart-icon green-chart-icon">◉</span>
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

                <span className="chart-icon blue-chart-icon">↗</span>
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

            {/* Search */}
            <form className="bill-search-form" onSubmit={handleSearch}>
              <input
                type="text"
                placeholder="Search by Bill ID..."
                value={searchInput}
                onChange={(event) =>
                  setSearchInput(event.target.value)
                }
              />

              <button type="submit">Search</button>

              {search && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                >
                  Clear
                </button>
              )}
            </form>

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

            {/* Sorting */}
            <div className="bill-sort-controls">
              <label htmlFor="bill-sort">Sort by:</label>

              <select
                id="bill-sort"
                value={sortBy}
                onChange={(event) =>
                  handleSortBy(event.target.value as SortBy)
                }
              >
                <option value="dueDate">Due Date</option>
                <option value="amount">Amount</option>
              </select>

              <button type="button" onClick={toggleSortOrder}>
                {sortOrder === "asc"
                  ? "Ascending ↑"
                  : "Descending ↓"}
              </button>
            </div>

            {/* Bills Table */}
            <div className="table-scroll">
              <table className="bills-table">
                <thead>
                  <tr>
                    <th>Billing Month</th>
                    <th>Bill Number</th>
                    <th>Meter</th>
                    <th>Consumption</th>
                    <th>Energy Charge</th>
                    <th>Fixed Charge</th>
                    <th>Tax</th>
                    <th>Late Fee</th>
                    <th>Total</th>
                    <th>Due Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {tableLoading ? (
                    <tr>
                      <td colSpan={12} className="empty-bills">
                        Loading bill history...
                      </td>
                    </tr>
                  ) : paginatedBills.length > 0 ? (
                    paginatedBills.map((bill) => {
                      const charges = getBillCharges(bill);
                      const isLegacy = charges.tariff === "legacy";
                      const breakdownTitle = isLegacy
                        ? LEGACY_TARIFF_NOTE
                        : undefined;

                      return (
                      <tr key={bill.id}>
                        <td>
                          <strong>{bill.month}</strong>
                          <br />
                          <span
                            className={`tariff-badge ${charges.tariff}`}
                            title={isLegacy ? LEGACY_TARIFF_NOTE : "Official Phase 3 tariff"}
                          >
                            {isLegacy ? "Legacy Tariff" : "Official Tariff"}
                          </span>
                        </td>

                        <td>{bill.id}</td>

                        <td>{meterNumbers[bill.meterId] ?? bill.meterId}</td>

                        <td>
                          {charges.units !== null
                            ? `${charges.units.toFixed(2)} kWh`
                            : "—"}
                        </td>

                        <td title={breakdownTitle}>
                          {formatCharge(charges.energyCharge)}
                        </td>

                        <td title={breakdownTitle}>
                          {formatCharge(charges.fixedCharge)}
                        </td>

                        <td title={breakdownTitle}>
                          {formatCharge(charges.tax)}
                        </td>

                        <td title={breakdownTitle}>
                          {formatCharge(charges.lateFee)}
                        </td>

                        <td className="bill-amount">
                          {formatCurrency(charges.total)}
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
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={12} className="empty-bills">
                        No matching bills found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {!tableLoading &&
              paginatedBills.some(
                (bill) => getBillCharges(bill).tariff === "legacy"
              ) && (
                <p className="tariff-note">
                  <span className="tariff-badge legacy">Legacy Tariff</span>{" "}
                  {LEGACY_TARIFF_NOTE}
                </p>
              )}

            {/* Server-side Pagination */}
            <div className="bills-pagination">
              <span>
                Showing {startItem} to {endItem} of {totalItems} bills
              </span>

              <div>
                <button
                  disabled={currentPage <= 1 || tableLoading}
                  onClick={() =>
                    setCurrentPage((page) => Math.max(1, page - 1))
                  }
                >
                  Previous
                </button>

                <span className="page-number">
                  {currentPage} / {totalPages}
                </span>

                <button
                  disabled={
                    currentPage >= totalPages || tableLoading
                  }
                  onClick={() =>
                    setCurrentPage((page) =>
                      Math.min(totalPages, page + 1)
                    )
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
