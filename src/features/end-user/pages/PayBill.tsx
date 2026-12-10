import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  CircleCheck,
  CircleX,
  CreditCard,
  Landmark,
  LoaderCircle,
  ShieldCheck,
  Smartphone,
  type LucideIcon,
} from "lucide-react";

import { useAuth } from "../../auth/context/AuthContext";
import { getBillDetails, type BillDetailsData } from "../services/billDetailsService";
import { formatCharge } from "../services/billCharges";
import { RecordNotFoundError } from "../services/ownership";
import {
  PAYMENT_METHODS,
  PaymentError,
  paymentService as defaultPaymentService,
  quoteBill,
  type PaymentMethod,
  type PaymentResult,
  type PaymentService,
} from "../services/paymentService";
import { downloadPaymentReceipt, ReceiptUnavailableError } from "../services/receiptService";

import "./BillDetails.css";
import "./PayBill.css";

const METHOD_ICONS: Record<PaymentMethod, LucideIcon> = {
  UPI: Smartphone,
  "Debit Card": CreditCard,
  "Credit Card": CreditCard,
  "Net Banking": Landmark,
};

const METHOD_HINTS: Record<PaymentMethod, string> = {
  UPI: "Simulated UPI collect request",
  "Debit Card": "Simulated card authorisation",
  "Credit Card": "Simulated card authorisation",
  "Net Banking": "Simulated bank redirect",
};

const formatCurrency = (amount: number) =>
  `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

type Phase = "form" | "processing" | "result";

interface PayBillProps {
  /** Injected in tests; the application uses the shared service instance. */
  service?: PaymentService;
}

function PayBill({ service = defaultPaymentService }: PayBillProps) {
  const { billId } = useParams<{ billId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id;

  const [details, setDetails] = useState<BillDetailsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [phase, setPhase] = useState<Phase>("form");
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [payError, setPayError] = useState("");
  const [receiptState, setReceiptState] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });

  // Blocks a second submission before React re-renders the disabled button.
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (!billId || !userId) {
        setLoadError(!billId ? "Bill ID is missing." : "Unable to identify the logged-in customer.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setLoadError("");
        const data = await getBillDetails(billId, userId);
        if (active) setDetails(data);
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof RecordNotFoundError
              ? "Bill not found."
              : "Unable to load the bill. Please check the server and try again."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [billId, userId]);

  if (loading) {
    return <div className="bill-details-message">Loading payment details...</div>;
  }

  if (loadError || !details) {
    return (
      <div className="bill-details-message error">
        <p>{loadError || "Bill not found."}</p>
        <button type="button" onClick={() => navigate("/user/bills")}>
          Back to Bills
        </button>
      </div>
    );
  }

  const { bill, meter } = details;
  const quote = quoteBill(bill);
  const alreadyPaid = bill.status === "Paid";
  const processing = phase === "processing";

  const handlePay = async () => {
    if (submitting.current || !method || !userId) return;

    submitting.current = true;
    setPhase("processing");
    setPayError("");
    setResult(null);

    try {
      const outcome = await service.payBill({
        billId: bill.id,
        userId,
        method,
        actorName: user?.name,
      });

      setResult(outcome);
      setPhase("result");

      if (outcome.outcome === "success") {
        setDetails((current) =>
          current ? { ...current, bill: { ...current.bill, status: "Paid" } } : current
        );
      }

      window.dispatchEvent(new Event("mdms:notifications-updated"));
    } catch (err) {
      setPhase("form");

      if (err instanceof PaymentError && err.code === "ALREADY_PAID") {
        setDetails((current) =>
          current ? { ...current, bill: { ...current.bill, status: "Paid" } } : current
        );
      }

      setPayError(
        err instanceof PaymentError || err instanceof RecordNotFoundError
          ? err.message
          : "The payment could not be processed. Please check the server and try again."
      );
    } finally {
      submitting.current = false;
    }
  };

  const handleRetry = () => {
    setResult(null);
    setPayError("");
    setPhase("form");
  };

  const handleReceipt = async () => {
    if (!result || !userId) return;

    setReceiptState({ busy: true, error: "" });

    try {
      await downloadPaymentReceipt(result.payment.id, userId);
      setReceiptState({ busy: false, error: "" });
    } catch (err) {
      setReceiptState({
        busy: false,
        error:
          err instanceof ReceiptUnavailableError || err instanceof RecordNotFoundError
            ? err.message
            : "The receipt could not be generated. Please try again.",
      });
    }
  };

  const summary = (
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
          <span className="detail-label">Meter Number</span>
          <strong>{meter ? meter.meterNumber : bill.meterId}</strong>
        </div>
        <div>
          <span className="detail-label">Consumption</span>
          <strong>{quote.units !== null ? `${quote.units.toFixed(2)} kWh` : "Not available"}</strong>
        </div>
        <div>
          <span className="detail-label">Original Bill Amount</span>
          <strong>{formatCurrency(quote.originalAmount)}</strong>
        </div>
        <div>
          <span className="detail-label">Late Fee</span>
          <strong>{quote.lateFee === null ? "Not applicable" : formatCharge(quote.lateFee)}</strong>
        </div>
        <div>
          <span className="detail-label">Total Payable</span>
          <strong className="detail-amount" data-testid="total-payable">
            {formatCurrency(quote.total)}
          </strong>
        </div>
      </div>

      {quote.tariff === "legacy" && (
        <p className="phase-note pay-note-left">
          Legacy bill: the original billed amount is payable. No late fee is added to legacy bills.
        </p>
      )}
    </section>
  );

  return (
    <div className="bill-details-page pay-bill-page">
      <button
        type="button"
        className="back-to-bills"
        onClick={() => navigate(`/user/bills/${encodeURIComponent(bill.id)}`)}
        disabled={processing}
      >
        ← Back to Bill Details
      </button>

      <div className="bill-details-heading">
        <div>
          <h1>Pay Bill</h1>
          <p>Choose a payment method to pay your electricity bill.</p>
        </div>
        <span className={`bill-status ${bill.status.toLowerCase()}`}>{bill.status}</span>
      </div>

      {summary}

      {phase === "result" && result ? (
        <section
          className={`payment-result ${result.outcome}`}
          role="status"
          aria-live="polite"
        >
          <div className="payment-result-icon" aria-hidden="true">
            {result.outcome === "success" ? <CircleCheck size={40} /> : <CircleX size={40} />}
          </div>

          <h2>{result.outcome === "success" ? "Payment Successful" : "Payment Failed"}</h2>
          <p>{result.message}</p>

          <dl className="payment-result-details">
            <div>
              <dt>Transaction ID</dt>
              <dd>{result.transactionId}</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>{formatCurrency(result.amount)}</dd>
            </div>
            <div>
              <dt>Payment Method</dt>
              <dd>{result.method}</dd>
            </div>
            <div>
              <dt>{result.outcome === "success" ? "Paid On" : "Attempted On"}</dt>
              <dd>{formatDateTime(result.payment.paidAt || result.payment.attemptedAt || new Date().toISOString())}</dd>
            </div>
          </dl>

          {result.warnings.length > 0 && (
            <ul className="payment-warnings">
              {result.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}

          {receiptState.error && <p className="payment-error" role="alert">{receiptState.error}</p>}

          <div className="bill-actions">
            {result.outcome === "success" ? (
              <>
                <button
                  type="button"
                  className="download-button"
                  onClick={handleReceipt}
                  disabled={receiptState.busy}
                >
                  {receiptState.busy ? "Preparing receipt..." : "↓ Download Receipt"}
                </button>
                <Link className="pay-button pay-link" to="/user/payments">
                  View Payment History
                </Link>
              </>
            ) : (
              <>
                <Link className="download-button pay-link" to="/user/bills">
                  Back to Bills
                </Link>
                <button type="button" className="pay-button" onClick={handleRetry}>
                  Retry Payment
                </button>
              </>
            )}
          </div>
        </section>
      ) : alreadyPaid ? (
        <section className="payment-result success" role="status">
          <div className="payment-result-icon" aria-hidden="true">
            <CircleCheck size={40} />
          </div>
          <h2>This bill has already been paid</h2>
          <p>{payError || "No further payment is needed for this bill."}</p>
          <div className="bill-actions">
            <Link className="download-button pay-link" to="/user/bills">
              Back to Bills
            </Link>
            <Link className="pay-button pay-link" to="/user/payments">
              View Payment History
            </Link>
          </div>
        </section>
      ) : (
        <section className="payment-method-card" aria-busy={processing}>
          <h2>Payment Method</h2>

          <div className="payment-methods" role="radiogroup" aria-label="Payment method">
            {PAYMENT_METHODS.map((option) => {
              const Icon = METHOD_ICONS[option];
              return (
                <label
                  key={option}
                  className={`payment-method-option ${method === option ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    value={option}
                    checked={method === option}
                    onChange={() => setMethod(option)}
                    disabled={processing}
                  />
                  <Icon size={22} aria-hidden="true" />
                  <span>
                    <strong>{option}</strong>
                    <small>{METHOD_HINTS[option]}</small>
                  </span>
                </label>
              );
            })}
          </div>

          <p className="mock-payment-note">
            <ShieldCheck size={16} aria-hidden="true" />
            Mock payment: no real money is charged and no card, UPI or bank details are collected.
          </p>

          {payError && (
            <p className="payment-error" role="alert">
              {payError}
            </p>
          )}

          {processing && (
            <p className="payment-processing" role="status" aria-live="polite">
              <LoaderCircle size={18} className="payment-spinner" aria-hidden="true" />
              Processing your payment. Please do not close this page...
            </p>
          )}

          <div className="bill-actions">
            <button
              type="button"
              className="pay-button"
              onClick={handlePay}
              disabled={!method || processing}
            >
              {processing ? "Processing..." : `Pay Now ${formatCurrency(quote.total)}`}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default PayBill;
