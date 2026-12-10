
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { useAuth } from "../../auth/context/AuthContext";

import {
  getBillDetails,
  type BillDetailsData,
} from "../services/billDetailsService";

import {
  LEGACY_TARIFF_NOTE,
  formatCharge,
  getBillCharges,
} from "../services/billCharges";
import { RecordNotFoundError } from "../services/ownership";
import {
  dailyEnergyCosts,
  roundCurrency,
} from "../../../shared/billing/tariff";

import "./BillDetails.css";

function BillDetails() {
  const { billId } = useParams<{ billId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id;

  const [details, setDetails] = useState<BillDetailsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Daily readings pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    let isMounted = true;

    const fetchDetails = async () => {
      if (!billId || !userId) {
        setError(
          !billId
            ? "Bill ID is missing."
            : "Unable to identify the logged-in customer."
        );
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");
        setDetails(null);
        setCurrentPage(1);

        const data = await getBillDetails(billId, userId);

        if (isMounted) {
          setDetails(data);
        }
      } catch (err) {
        console.error("Failed to load bill details:", err);

        if (isMounted) {
          setError(
            err instanceof RecordNotFoundError
              ? "Bill not found."
              : "Unable to load bill details. Please check the server and try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchDetails();

    return () => {
      isMounted = false;
    };
  }, [billId, userId]);

  const formatDate = (date: string) => {
    return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  };

  const formatCurrency = (amount: number) => {
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  // Unavailable (null) charges show as N/A, never as ₹0
  const formatOptionalCurrency = formatCharge;

  const handleDownloadPDF = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="bill-details-message">
        Loading bill details...
      </div>
    );
  }

  if (error || !details) {
    return (
      <div className="bill-details-message error">
        <p>{error || "Bill not found."}</p>

        <button onClick={() => navigate("/user/bills")}>
          Back to Bills
        </button>
      </div>
    );
  }

  const { bill, meter } = details;
  const charges = getBillCharges(bill);
  const isOfficial = charges.tariff === "official";

  // Daily rows: stored units are the day's consumption,
  // stored readings are the cumulative register at the end of the day.
  const readings = details.readings.map((item) => ({
    ...item,
    units: Number(item.units) || 0,
    reading: Number(item.reading),
  }));

  const officialDailyCosts = isOfficial
    ? dailyEnergyCosts(readings.map((item) => item.units))
    : [];

  // Daily energy costs always add up to the bill's energy charge
  if (
    isOfficial &&
    charges.energyCharge !== null &&
    officialDailyCosts.length > 0
  ) {
    const dailySum = officialDailyCosts.reduce(
      (total, cost) => total + cost,
      0
    );

    const last = officialDailyCosts.length - 1;

    officialDailyCosts[last] = roundCurrency(
      officialDailyCosts[last] + charges.energyCharge - dailySum
    );
  }

  const dailyRows = readings.map((item, index) => ({
    ...item,
    dayCost: isOfficial
      ? officialDailyCosts[index]
      : Number(item.cost) || 0,
  }));

  // Pagination calculations
  const totalPages = Math.ceil(dailyRows.length / pageSize);

  const startIndex = (currentPage - 1) * pageSize;

  const endIndex = Math.min(
    startIndex + pageSize,
    dailyRows.length
  );

  const paginatedRows = dailyRows.slice(startIndex, endIndex);

  const totalConsumption = dailyRows.reduce(
    (total, item) => total + item.units,
    0
  );

  const totalDailyCost = dailyRows.reduce(
    (total, item) => total + item.dayCost,
    0
  );

  const openingReading =
    dailyRows.length > 0 && Number.isFinite(dailyRows[0].reading)
      ? dailyRows[0].reading - dailyRows[0].units
      : null;

  const closingReading =
    dailyRows.length > 0 &&
    Number.isFinite(dailyRows[dailyRows.length - 1].reading)
      ? dailyRows[dailyRows.length - 1].reading
      : null;

  // Billing period: the calendar month of the bill
  const billingPeriod = (() => {
    const match = /^(\d{4})-(\d{2})$/.exec(bill.monthKey ?? "");

    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const lastDay = new Date(year, month, 0).getDate();

      return `${formatDate(`${match[1]}-${match[2]}-01`)} – ${formatDate(
        `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`
      )}`;
    }

    return dailyRows.length > 0
      ? `${formatDate(dailyRows[0].date)} – ${formatDate(
          dailyRows[dailyRows.length - 1].date
        )}`
      : "Not available";
  })();

  const legacyDifference = Number(
    (charges.total - totalDailyCost).toFixed(2)
  );

  return (
    <div className="bill-details-page">
      <button
        className="back-to-bills no-print"
        onClick={() => navigate("/user/bills")}
      >
        ← Back to Bills
      </button>

      <div className="bill-details-heading">
        <div>
          <h1>Bill Details</h1>
          <p>
            View your electricity bill and daily consumption details.
          </p>
        </div>

        <div>
          <span
            className={`tariff-badge ${charges.tariff}`}
            title={isOfficial ? "Official Phase 3 tariff" : LEGACY_TARIFF_NOTE}
          >
            {isOfficial ? "Official Tariff" : "Legacy Tariff"}
          </span>{" "}
          <span className={`bill-status ${bill.status.toLowerCase()}`}>
            {bill.status}
          </span>
        </div>
      </div>

      <section className="bill-overview">
        <div className="bill-overview-top">
          <div>
            <span className="detail-label">Billing Month</span>
            <h2>{bill.month}</h2>
          </div>

          <div className="bill-icon">₹</div>
        </div>

        <div className="bill-overview-grid">
          <div>
            <span className="detail-label">Bill Number</span>
            <strong>{bill.id}</strong>
          </div>

          <div>
            <span className="detail-label">Meter</span>
            <strong>
              {meter
                ? `${meter.meterNumber} (${bill.meterId})`
                : bill.meterId}
            </strong>
          </div>

          <div>
            <span className="detail-label">Due Date</span>
            <strong>{formatDate(bill.dueDate)}</strong>
          </div>

          <div>
            <span className="detail-label">Total Amount</span>
            <strong className="detail-amount">
              {formatCurrency(charges.total)}
            </strong>
          </div>

          <div>
            <span className="detail-label">Payment Status</span>
            <strong>{bill.status}</strong>
          </div>

          <div>
            <span className="detail-label">Meter Status</span>
            <strong>{meter?.status ?? "Not available"}</strong>
          </div>

          <div>
            <span className="detail-label">Tariff Category</span>
            <strong>
              {bill.tariffCategory ??
                meter?.tariffCategory ??
                "Not available"}
            </strong>
          </div>

          <div>
            <span className="detail-label">Generated On</span>
            <strong>
              {bill.generatedDate
                ? formatDate(bill.generatedDate)
                : "Not available"}
            </strong>
          </div>
        </div>
      </section>

      <section className="bill-overview">
        <div className="bill-overview-top">
          <div>
            <span className="detail-label">Charges</span>
            <h2>
              {isOfficial ? "Official Phase 3 tariff" : "Legacy tariff"}
            </h2>
          </div>
        </div>

        <div className="bill-overview-grid">
          <div>
            <span className="detail-label">Energy Charge</span>
            <strong>{formatOptionalCurrency(charges.energyCharge)}</strong>
          </div>

          <div>
            <span className="detail-label">Fixed Charge</span>
            <strong>{formatOptionalCurrency(charges.fixedCharge)}</strong>
          </div>

          <div>
            <span className="detail-label">Electricity Tax (5%)</span>
            <strong>{formatOptionalCurrency(charges.tax)}</strong>
          </div>

          <div>
            <span className="detail-label">Late Fee</span>
            <strong>{formatOptionalCurrency(charges.lateFee)}</strong>
          </div>
        </div>

        {!isOfficial && (
          <p className="phase-note">
            {LEGACY_TARIFF_NOTE} The total shown is the amount originally
            billed.
          </p>
        )}
      </section>

      <section className="reading-summary">
        <div className="reading-summary-card">
          <span>Billing Period</span>
          <strong>{billingPeriod}</strong>
        </div>

        <div className="reading-summary-card">
          <span>Opening Reading</span>
          <strong>
            {openingReading !== null
              ? `${openingReading.toFixed(2)} kWh`
              : "Not available"}
          </strong>
        </div>

        <div className="reading-summary-card">
          <span>Closing Reading</span>
          <strong>
            {closingReading !== null
              ? `${closingReading.toFixed(2)} kWh`
              : "Not available"}
          </strong>
        </div>

        <div className="reading-summary-card">
          <span>Total Consumption</span>
          <strong>
            {(charges.units ?? totalConsumption).toFixed(2)} kWh
          </strong>
        </div>

        <div className="reading-summary-card">
          <span>Total Reading Records</span>
          <strong>{dailyRows.length}</strong>
        </div>

        <div className="reading-summary-card">
          <span>
            {isOfficial
              ? "Daily Energy Cost Total"
              : "Total Daily Reading Cost"}
          </span>
          <strong>{formatCurrency(totalDailyCost)}</strong>
        </div>
      </section>

      <section className="daily-readings-card">
        <div className="readings-header">
          <div>
            <h2>Daily Consumption Details</h2>
            <p>
              Meter readings and consumption breakdown for this bill.
            </p>
          </div>

          <button
            className="print-button no-print"
            onClick={handleDownloadPDF}
          >
            🖨 Print
          </button>
        </div>

        <div className="readings-table-wrapper">
          <table className="readings-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Meter Reading (kWh)</th>
                <th>Consumption (kWh)</th>
                <th>{isOfficial ? "Energy Cost (₹)" : "Cost (₹)"}</th>
              </tr>
            </thead>

            <tbody>
              {dailyRows.length > 0 ? (
                paginatedRows.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDate(item.date)}</td>

                    <td>
                      {Number.isFinite(item.reading)
                        ? item.reading.toFixed(2)
                        : "—"}
                    </td>

                    <td>{item.units.toFixed(2)}</td>

                    <td>{formatCurrency(item.dayCost)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="no-readings">
                    No daily readings available for this bill.
                  </td>
                </tr>
              )}
            </tbody>

            {dailyRows.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={2}>Daily total</td>
                  <td>{totalConsumption.toFixed(2)}</td>
                  <td>{formatCurrency(totalDailyCost)}</td>
                </tr>

                {isOfficial ? (
                  <>
                    <tr>
                      <td colSpan={3}>Fixed charge</td>
                      <td>
                        {formatOptionalCurrency(charges.fixedCharge)}
                      </td>
                    </tr>

                    <tr>
                      <td colSpan={3}>Electricity tax (5%)</td>
                      <td>{formatOptionalCurrency(charges.tax)}</td>
                    </tr>

                    <tr>
                      <td colSpan={3}>Late fee</td>
                      <td>{formatOptionalCurrency(charges.lateFee)}</td>
                    </tr>

                    <tr>
                      <td colSpan={3}>
                        <strong>Total amount</strong>
                      </td>
                      <td>
                        <strong>{formatCurrency(charges.total)}</strong>
                      </td>
                    </tr>
                  </>
                ) : (
                  <tr>
                    <td colSpan={3}>
                      Billed amount
                      {legacyDifference !== 0 &&
                        ` (legacy bill: differs from the daily costs by ${formatCurrency(
                          Math.abs(legacyDifference)
                        )})`}
                    </td>
                    <td>
                      <strong>{formatCurrency(charges.total)}</strong>
                    </td>
                  </tr>
                )}
              </tfoot>
            )}
          </table>
        </div>

        {/* Daily readings pagination */}
        {dailyRows.length > 0 && (
          <div className="readings-pagination no-print">
            <span className="pagination-info">
              Showing {startIndex + 1}–{endIndex} of {dailyRows.length} records
            </span>

            <div className="pagination-controls">
              <button
                type="button"
                className="pagination-button"
                disabled={currentPage === 1}
                onClick={() =>
                  setCurrentPage((page) => Math.max(1, page - 1))
                }
              >
                Previous
              </button>

              {Array.from(
                { length: totalPages },
                (_, index) => index + 1
              ).map((page) => (
                <button
                  type="button"
                  key={page}
                  className={`pagination-button ${
                    currentPage === page ? "active" : ""
                  }`}
                  aria-current={
                    currentPage === page ? "page" : undefined
                  }
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}

              <button
                type="button"
                className="pagination-button"
                disabled={currentPage === totalPages}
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
        )}
      </section>

      <div className="bill-actions no-print">
        <button
          className="download-button"
          onClick={handleDownloadPDF}
        >
          ↓ Download PDF
        </button>

        {bill.status === "Paid" ? (
          <button
            className="pay-button pay-button-active"
            onClick={() => navigate("/user/payments")}
          >
            View Payment History
          </button>
        ) : (
          <button
            className="pay-button pay-button-active"
            onClick={() =>
              navigate(
                `/user/bills/${encodeURIComponent(bill.id)}/pay`
              )
            }
          >
            Pay Now
          </button>
        )}
      </div>

      <p className="phase-note no-print">
        Download your bill using the browser's Save as PDF option.
        {bill.status === "Paid" &&
          " Payment receipts are available in Payment History."}
      </p>
    </div>
  );
}

export default BillDetails;
