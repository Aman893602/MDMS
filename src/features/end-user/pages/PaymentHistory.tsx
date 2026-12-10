import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../../auth/context/AuthContext";
import {
  getPaymentHistory,
  PAYMENT_METHODS,
  type PaymentHistoryItem,
} from "../services/paymentService";
import { RecordNotFoundError } from "../services/ownership";
import { downloadPaymentReceipt, ReceiptUnavailableError } from "../services/receiptService";

import "./Bills.css";
import "./PaymentHistory.css";

type StatusFilter = "All" | "Successful" | "Failed";

const formatCurrency = (amount: number) =>
  `₹${Number(amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Phase 3 payments have an exact time; older payments only a date.
const formatPaymentDate = (value: string) => {
  if (!value) return "Not available";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? `${value}T00:00:00` : value);
  return dateOnly
    ? date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

function PaymentHistory() {
  const { user } = useAuth();
  const userId = user?.id;

  const [items, setItems] = useState<PaymentHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("All");
  const [method, setMethod] = useState("All");

  const [downloading, setDownloading] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState("");

  const load = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setError("Unable to identify the logged-in customer.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      setItems(await getPaymentHistory(userId));
    } catch (err) {
      console.error("Failed to load payment history:", err);
      setError("Unable to load your payment history. Please check the server and try again.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    // load() updates state after its request completes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return items.filter((item) => {
      if (status === "Successful" && !item.successful) return false;
      if (status === "Failed" && item.successful) return false;
      if (method !== "All" && item.payment.method !== method) return false;
      if (!term) return true;
      return [item.transactionId, item.billNumber, item.billingMonth].some((value) =>
        value.toLowerCase().includes(term)
      );
    });
  }, [items, search, status, method]);

  const summary = useMemo(() => {
    const successful = items.filter((item) => item.successful);
    return {
      total: successful.reduce((sum, item) => sum + Number(item.payment.amount || 0), 0),
      successful: successful.length,
      failed: items.length - successful.length,
    };
  }, [items]);

  const handleReceipt = async (item: PaymentHistoryItem) => {
    if (!userId || !item.successful) return;

    setDownloading(item.payment.id);
    setReceiptError("");

    try {
      await downloadPaymentReceipt(item.payment.id, userId);
    } catch (err) {
      setReceiptError(
        err instanceof ReceiptUnavailableError || err instanceof RecordNotFoundError
          ? err.message
          : "The receipt could not be generated. Please try again."
      );
    } finally {
      setDownloading(null);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setStatus("All");
    setMethod("All");
  };

  return (
    <div className="bills-page payment-history-page">
      <div className="bills-heading">
        <div>
          <h1>Payment History</h1>
          <p>Your bill payments, payment attempts and receipts.</p>
        </div>
      </div>

      {loading ? (
        <div className="bills-message">Loading your payment history...</div>
      ) : error ? (
        <div className="bills-message error-message" role="alert">
          <p>{error}</p>
          <button type="button" className="view-bill-button" onClick={load}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="bill-summary">
            <div className="bill-summary-card paid-summary">
              <span>Total Paid</span>
              <strong>{formatCurrency(summary.total)}</strong>
            </div>
            <div className="bill-summary-card">
              <span>Successful Payments</span>
              <strong>{summary.successful}</strong>
            </div>
            <div className="bill-summary-card overdue-summary">
              <span>Failed Attempts</span>
              <strong>{summary.failed}</strong>
            </div>
          </div>

          <section className="bills-table-card">
            <div className="bills-table-header">
              <h2>Transactions</h2>
              <p>Receipts are available for successful payments only.</p>
            </div>

            <div className="payment-history-filters">
              <label>
                Search
                <input
                  type="search"
                  value={search}
                  placeholder="Transaction ID, bill number or month"
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>

              <label>
                Status
                <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
                  <option value="All">All</option>
                  <option value="Successful">Successful</option>
                  <option value="Failed">Failed</option>
                </select>
              </label>

              <label>
                Payment Method
                <select value={method} onChange={(event) => setMethod(event.target.value)}>
                  <option value="All">All</option>
                  {PAYMENT_METHODS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>

              <button type="button" className="view-bill-button" onClick={clearFilters}>
                Clear Filters
              </button>
            </div>

            {receiptError && (
              <p className="payment-history-error" role="alert">
                {receiptError}
              </p>
            )}

            {items.length === 0 ? (
              <div className="empty-bills">
                <p>You have not made any payments yet.</p>
                <Link className="view-bill-button" to="/user/bills">
                  View Bills
                </Link>
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty-bills">No payments match the selected filters.</div>
            ) : (
              <div className="table-scroll">
                <table className="bills-table payment-history-table">
                  <thead>
                    <tr>
                      <th>Transaction ID</th>
                      <th>Bill Number</th>
                      <th>Billing Month</th>
                      <th>Payment Date</th>
                      <th>Method</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => (
                      <tr key={item.payment.id}>
                        <td className="transaction-id">{item.transactionId}</td>
                        <td>
                          <Link to={`/user/bills/${encodeURIComponent(item.billNumber)}`}>
                            {item.billNumber}
                          </Link>
                        </td>
                        <td>{item.billingMonth}</td>
                        <td>{formatPaymentDate(item.timestamp)}</td>
                        <td>{item.payment.method}</td>
                        <td className="bill-amount">{formatCurrency(item.payment.amount)}</td>
                        <td>
                          <span className={`bill-status ${item.successful ? "paid" : "overdue"}`}>
                            {item.successful ? "Successful" : "Failed"}
                          </span>
                        </td>
                        <td>
                          {item.successful ? (
                            <button
                              type="button"
                              className="view-bill-button"
                              onClick={() => handleReceipt(item)}
                              disabled={downloading !== null}
                              aria-label={`Download receipt for ${item.transactionId}`}
                            >
                              {downloading === item.payment.id ? "Preparing..." : "Receipt"}
                            </button>
                          ) : (
                            <span className="receipt-unavailable" title="Failed payments have no receipt">
                              Not available
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="payment-history-count">
              Showing {filtered.length} of {items.length} transactions
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default PaymentHistory;
