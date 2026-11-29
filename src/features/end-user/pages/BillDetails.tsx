
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  getBillDetails,
  type BillDay,
} from "../services/billDetailsService";

import type { Bill } from "../services/billService";
import "./BillDetails.css";

function BillDetails() {
  const { billId } = useParams<{ billId: string }>();
  const navigate = useNavigate();

  const [bill, setBill] = useState<Bill | null>(null);
  const [readings, setReadings] = useState<BillDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    const fetchDetails = async () => {
      if (!billId) {
        setError("Bill ID is missing.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");
        setBill(null);
        setReadings([]);

        const data = await getBillDetails(billId);

        if (isMounted) {
          setBill(data.bill);
          setReadings(data.readings);
        }
      } catch (err) {
        console.error("Failed to load bill details:", err);

        if (isMounted) {
          setError(
            "Unable to load bill details. Please check the server and try again."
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
  }, [billId]);

  const formatDate = (date: string) => {
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatCurrency = (amount: number) => {
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  // Convert values safely into numbers.
  const getValidNumber = (value: unknown): number | null => {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
  };

  // Sort readings chronologically.
  const sortedReadings = [...readings].sort(
    (a, b) =>
      new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  // Calculate consumption from consecutive meter readings.
  const readingsWithConsumption = sortedReadings.map(
    (item, index) => {
      const currentReading = getValidNumber(item.reading);

      const previousReading =
        index > 0
          ? getValidNumber(sortedReadings[index - 1].reading)
          : null;

      const consumption =
        currentReading !== null && previousReading !== null
          ? currentReading - previousReading
          : null;

      const cost = getValidNumber(item.cost) ?? 0;

      return {
        ...item,
        calculatedConsumption:
          consumption !== null && consumption >= 0
            ? consumption
            : null,
        safeReading: currentReading,
        safeCost: cost,
      };
    }
  );

  const totalConsumption = readingsWithConsumption.reduce(
    (total, item) =>
      total + (item.calculatedConsumption ?? 0),
    0
  );

  const totalReadingCost = readingsWithConsumption.reduce(
    (total, item) => total + item.safeCost,
    0
  );

  if (loading) {
    return (
      <div className="bill-details-message">
        Loading bill details...
      </div>
    );
  }

  if (error || !bill) {
    return (
      <div className="bill-details-message error">
        <p>{error || "Bill not found."}</p>

        <button onClick={() => navigate("/user/bills")}>
          Back to Bills
        </button>
      </div>
    );
  }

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

        <span className={`bill-status ${bill.status.toLowerCase()}`}>
          {bill.status}
        </span>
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
            <span className="detail-label">Bill ID</span>
            <strong>{bill.id}</strong>
          </div>

          <div>
            <span className="detail-label">Meter ID</span>
            <strong>{bill.meterId}</strong>
          </div>

          <div>
            <span className="detail-label">Due Date</span>
            <strong>{formatDate(bill.dueDate)}</strong>
          </div>

          <div>
            <span className="detail-label">Bill Amount</span>
            <strong className="detail-amount">
              {formatCurrency(bill.amount)}
            </strong>
          </div>
        </div>
      </section>

      <section className="reading-summary">
        <div className="reading-summary-card">
          <span>Total Reading Records</span>
          <strong>{readingsWithConsumption.length}</strong>
        </div>

        <div className="reading-summary-card">
          <span>Total Consumption</span>
          <strong>{totalConsumption.toFixed(2)} kWh</strong>
        </div>

        <div className="reading-summary-card">
          <span>Total Daily Reading Cost</span>
          <strong>{formatCurrency(totalReadingCost)}</strong>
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
            onClick={() => window.print()}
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
                <th>Cost (₹)</th>
              </tr>
            </thead>

            <tbody>
              {readingsWithConsumption.length > 0 ? (
                readingsWithConsumption.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDate(item.date)}</td>

                    <td>
                      {item.safeReading !== null
                        ? item.safeReading.toFixed(2)
                        : "—"}
                    </td>

                    <td>
                      {item.calculatedConsumption !== null
                        ? item.calculatedConsumption.toFixed(2)
                        : "—"}
                    </td>

                    <td>{formatCurrency(item.safeCost)}</td>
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
          </table>
        </div>
      </section>

      <div className="bill-actions no-print">
        <button className="download-button" disabled>
          ↓ Download PDF
        </button>

        <button className="pay-button" disabled>
          Pay Now
        </button>
      </div>

      <p className="phase-note no-print">
        Payment and PDF download features are not enabled in Phase 1.
      </p>

    </div>
  );
}

export default BillDetails;
