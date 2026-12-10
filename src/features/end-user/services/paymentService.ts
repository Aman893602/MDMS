// MDMS Phase 3 - mock payment service (End User).
//
// The Phase 3 brief allows a simulated gateway instead of a real one. Nothing
// here contacts a payment provider, and no card, UPI or bank details are ever
// requested, stored or sent: the customer only chooses a payment method.
//
// Flow of payBill():
//   1. Acquire a per-bill lock (in this tab and, best effort, across tabs).
//   2. Re-read the bill and its payments: an owned, unpaid bill with no
//      successful payment is required.
//   3. Calculate the payable amount with the shared bill logic (legacy bills
//      keep their stored amount).
//   4. Simulate processing (delay) and decide success or failure.
//   5. Re-check the bill and payments again, then save the result:
//        success -> payment (status "Paid"), bill status "Paid",
//                   customer notification, audit entry;
//        failure -> failed payment attempt (status "Failed"), notification,
//                   audit entry. The bill is not changed and can be retried.
//
// DUPLICATE PROTECTION LIMITS (JSON Server):
// JSON Server has no transactions, no conditional (compare-and-set) writes and
// no unique constraints. The checks above stop double clicks, repeated
// requests from this browser and payments of bills that are already paid, but
// two different browsers submitting within the same moment could still both
// pass the checks. Closing that gap needs an atomic server-side payment
// endpoint, which requires agreement with the team.

import API from "../../../services/http";
import { roundCurrency } from "../../../shared/billing/tariff";

import type { Bill } from "./billService";
import { getUserBills } from "./billService";
import { getBillCharges } from "./billCharges";
import { recordEndUserAudit } from "./auditService";
import { assertOwnedBy, onlyOwnedBy, RecordNotFoundError } from "./ownership";

export const PAYMENT_METHODS = ["UPI", "Debit Card", "Credit Card", "Net Banking"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Existing payments use "Paid" for a successful payment. */
export type PaymentStatus = "Paid" | "Failed";

export interface Payment {
  id: string;
  userId: string;
  billId: string;
  meterId?: string;
  amount: number;
  method: string;
  status: PaymentStatus | string;
  /** YYYY-MM-DD, present on every successful payment (existing and new). */
  paidOn?: string;
  /** Existing payments store their reference here. */
  transactionRef?: string;
  // Fields written by the Phase 3 mock gateway
  transactionId?: string;
  customerId?: string;
  paidAt?: string;
  attemptedAt?: string;
  failureReason?: string;
  source?: string;
}

export const isSuccessfulPayment = (payment: Pick<Payment, "status">): boolean =>
  String(payment.status).toLowerCase() === "paid";

export const transactionIdOf = (payment: Payment): string =>
  payment.transactionId || payment.transactionRef || payment.id;

/** When the payment happened: exact time for Phase 3 payments, date for older ones. */
export const paymentTimestampOf = (payment: Payment): string =>
  payment.paidAt || payment.attemptedAt || payment.paidOn || "";

export type PaymentErrorCode =
  | "ALREADY_PAID"
  | "IN_PROGRESS"
  | "NOT_PAYABLE"
  | "INVALID_METHOD"
  | "SAVE_FAILED";

export class PaymentError extends Error {
  readonly code: PaymentErrorCode;

  constructor(code: PaymentErrorCode, message: string) {
    super(message);
    this.name = "PaymentError";
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Payable amount
// ---------------------------------------------------------------------------

export interface PaymentQuote {
  billId: string;
  month: string;
  meterId: string;
  units: number | null;
  tariff: "official" | "legacy";
  /** Bill amount before any late fee. */
  originalAmount: number;
  /** Late fee added now; null when it does not apply to the tariff (legacy). */
  lateFee: number | null;
  total: number;
}

/**
 * Payable amount from the shared bill logic (getBillCharges / calculateBill).
 * Legacy bills keep their stored amount and are never recalculated.
 */
export function quoteBill(bill: Bill, today: Date = new Date()): PaymentQuote {
  const charges = getBillCharges(bill, today);
  const lateFee = charges.lateFee;

  return {
    billId: bill.id,
    month: bill.month,
    meterId: bill.meterId,
    units: charges.units,
    tariff: charges.tariff,
    originalAmount:
      charges.tariff === "legacy"
        ? Number(bill.amount || 0)
        : roundCurrency(charges.total - (lateFee ?? 0)),
    lateFee,
    total: charges.total,
  };
}

// ---------------------------------------------------------------------------
// Mock gateway configuration
// ---------------------------------------------------------------------------

export type MockOutcome = "success" | "failure";

export interface MockGatewayConfig {
  /** Probability (0-1) that a simulated payment succeeds. */
  successRate: number;
  /** Simulated processing time in milliseconds. */
  delayMs: number;
  /** Forces every payment to succeed or fail (development and tests). */
  forcedOutcome?: MockOutcome;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const numberOr = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  return value !== undefined && value !== "" && Number.isFinite(parsed) ? parsed : fallback;
};

/**
 * Reads VITE_MOCK_PAYMENT_SUCCESS_RATE (default 0.85),
 * VITE_MOCK_PAYMENT_DELAY_MS (default 1500) and
 * VITE_MOCK_PAYMENT_OUTCOME ("success" | "failure", optional).
 */
export function readMockGatewayConfig(
  env: Record<string, unknown> = import.meta.env
): MockGatewayConfig {
  const outcome = String(env.VITE_MOCK_PAYMENT_OUTCOME ?? "").toLowerCase();

  return {
    successRate: clamp(numberOr(env.VITE_MOCK_PAYMENT_SUCCESS_RATE, 0.85), 0, 1),
    delayMs: clamp(numberOr(env.VITE_MOCK_PAYMENT_DELAY_MS, 1500), 0, 30000),
    forcedOutcome: outcome === "success" || outcome === "failure" ? outcome : undefined,
  };
}

const FAILURE_REASONS: Record<PaymentMethod, string> = {
  UPI: "The UPI request was declined. No money was deducted.",
  "Debit Card": "The card payment was declined by the issuing bank. No money was deducted.",
  "Credit Card": "The card payment was declined by the issuing bank. No money was deducted.",
  "Net Banking": "The bank did not confirm the payment. No money was deducted.",
};

// ---------------------------------------------------------------------------
// Transaction IDs
// ---------------------------------------------------------------------------

const pad = (value: number) => String(value).padStart(2, "0");

const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const randomToken = (length: number) => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
};

/** MOCKTXN-YYYYMMDDHHMMSS-XXXXXXXXXX: time stamp plus 10 random characters. */
export function generateTransactionId(now: Date = new Date()): string {
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

  return `MOCKTXN-${stamp}-${randomToken(10)}`;
}

// ---------------------------------------------------------------------------
// Per-bill lock
// ---------------------------------------------------------------------------

const LOCK_PREFIX = "mdms.paymentLock.";
const LOCK_TTL_MS = 60_000;

interface LockStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const defaultLockStore = (): LockStore | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export interface PayBillInput {
  billId: string;
  userId: string;
  method: string;
  actorName?: string;
  /** Forces the simulated outcome of this one payment (tests and demos). */
  outcome?: MockOutcome;
}

export interface PaymentResult {
  outcome: MockOutcome;
  payment: Payment;
  transactionId: string;
  amount: number;
  method: PaymentMethod;
  message: string;
  /** Follow-up steps that could not be saved (the payment itself was). */
  warnings: string[];
}

export interface PaymentServiceOptions {
  api?: Pick<typeof API, "get" | "post" | "patch">;
  config?: Partial<MockGatewayConfig>;
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  createTransactionId?: (now: Date) => string;
  lockStore?: LockStore | null;
  audit?: typeof recordEndUserAudit;
}

const isNotFound = (error: unknown) =>
  (error as { response?: { status?: number } })?.response?.status === 404;

const formatAmount = (amount: number) =>
  `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function createPaymentService(options: PaymentServiceOptions = {}) {
  const api = options.api ?? API;
  const config: MockGatewayConfig = { ...readMockGatewayConfig(), ...options.config };
  const random = options.random ?? Math.random;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? (() => new Date());
  const createTransactionId = options.createTransactionId ?? generateTransactionId;
  const lockStore = options.lockStore === undefined ? defaultLockStore() : options.lockStore;
  const audit = options.audit ?? recordEndUserAudit;

  // Bills being paid in this tab.
  const inFlight = new Set<string>();

  const acquireLock = (billId: string): string => {
    if (inFlight.has(billId)) {
      throw new PaymentError("IN_PROGRESS", "A payment for this bill is already being processed.");
    }

    const token = randomToken(12);

    if (lockStore) {
      const key = LOCK_PREFIX + billId;
      try {
        const existing = JSON.parse(lockStore.getItem(key) || "null") as { token: string; expiresAt: number } | null;
        if (existing && existing.expiresAt > now().getTime()) {
          throw new PaymentError(
            "IN_PROGRESS",
            "A payment for this bill is already being processed in another window."
          );
        }
        lockStore.setItem(key, JSON.stringify({ token, expiresAt: now().getTime() + LOCK_TTL_MS }));
      } catch (error) {
        if (error instanceof PaymentError) throw error;
        // Storage unavailable: the in-tab lock still applies.
      }
    }

    inFlight.add(billId);
    return token;
  };

  const releaseLock = (billId: string, token: string) => {
    inFlight.delete(billId);
    if (!lockStore) return;
    const key = LOCK_PREFIX + billId;
    try {
      const existing = JSON.parse(lockStore.getItem(key) || "null") as { token: string } | null;
      if (existing?.token === token) lockStore.removeItem(key);
    } catch {
      // Ignore storage errors; the lock expires on its own.
    }
  };

  const loadOwnedBill = async (billId: string, userId: string): Promise<Bill> => {
    try {
      const response = await api.get<Bill>(`/bills/${encodeURIComponent(billId)}`);
      return assertOwnedBy(response.data, userId, "Bill");
    } catch (error) {
      if (isNotFound(error)) throw new RecordNotFoundError("Bill");
      throw error;
    }
  };

  const loadBillPayments = async (billId: string): Promise<Payment[]> => {
    const response = await api.get<Payment[]>("/payments", { params: { billId } });
    return response.data.filter((payment) => String(payment.billId) === String(billId));
  };

  /**
   * Throws ALREADY_PAID when the bill is paid or has a successful payment.
   * A successful payment whose bill was never marked Paid (an interrupted
   * earlier save) is reconciled by marking the bill Paid.
   */
  const assertUnpaid = async (bill: Bill): Promise<void> => {
    if (String(bill.status).toLowerCase() === "paid") {
      throw new PaymentError("ALREADY_PAID", "This bill has already been paid.");
    }

    const payments = await loadBillPayments(bill.id);

    if (payments.some(isSuccessfulPayment)) {
      try {
        await api.patch(`/bills/${encodeURIComponent(bill.id)}`, { status: "Paid" });
      } catch {
        // The payment is recorded; the bill status is corrected on the next attempt.
      }
      throw new PaymentError("ALREADY_PAID", "This bill has already been paid.");
    }
  };

  async function payBill(input: PayBillInput): Promise<PaymentResult> {
    const { billId, userId } = input;

    if (!billId || !userId) throw new RecordNotFoundError("Bill");

    if (!(PAYMENT_METHODS as readonly string[]).includes(input.method)) {
      throw new PaymentError("INVALID_METHOD", "Please choose a payment method.");
    }

    const method = input.method as PaymentMethod;
    const token = acquireLock(billId);

    try {
      // Checks before processing
      const bill = await loadOwnedBill(billId, userId);

      try {
        await assertUnpaid(bill);
      } catch (error) {
        if (error instanceof PaymentError && error.code === "ALREADY_PAID") {
          await audit({
            actorId: userId,
            actorName: input.actorName,
            action: "Duplicate payment blocked",
            resourceType: "Bill",
            resourceId: bill.id,
            result: "Failed",
            details: `Payment by ${method} refused: the bill is already paid.`,
          });
        }
        throw error;
      }

      const quote = quoteBill(bill, now());

      if (!(quote.total > 0)) {
        throw new PaymentError("NOT_PAYABLE", "This bill has no amount to pay.");
      }

      const transactionId = createTransactionId(now());

      await audit({
        actorId: userId,
        actorName: input.actorName,
        action: "Payment initiated",
        resourceType: "Bill",
        resourceId: bill.id,
        result: "Success",
        details: `${formatAmount(quote.total)} by ${method} (mock gateway). Transaction ${transactionId}.`,
      });

      // Simulated processing
      await sleep(config.delayMs);

      const outcome: MockOutcome =
        input.outcome ?? config.forcedOutcome ?? (random() < config.successRate ? "success" : "failure");

      // The bill may have been paid elsewhere while this payment was processing
      const latest = await loadOwnedBill(billId, userId);
      await assertUnpaid(latest);

      const processedAt = now();
      const warnings: string[] = [];

      if (outcome === "success") {
        const payment: Payment = {
          id: `PAY-${transactionId}`,
          userId,
          customerId: userId,
          billId: bill.id,
          meterId: bill.meterId,
          amount: quote.total,
          method,
          status: "Paid",
          paidOn: localDateKey(processedAt),
          paidAt: processedAt.toISOString(),
          transactionRef: transactionId,
          transactionId,
          source: "Mock payment gateway",
        };

        let saved: Payment;
        try {
          saved = (await api.post<Payment>("/payments", payment)).data ?? payment;
        } catch {
          await audit({
            actorId: userId,
            actorName: input.actorName,
            action: "Payment failed",
            resourceType: "Bill",
            resourceId: bill.id,
            result: "Failed",
            details: `Transaction ${transactionId} could not be saved. The bill was not changed.`,
          });
          throw new PaymentError(
            "SAVE_FAILED",
            "The payment could not be saved. Your bill has not been marked as paid. Please try again."
          );
        }

        try {
          await api.patch(`/bills/${encodeURIComponent(bill.id)}`, { status: "Paid" });
        } catch {
          warnings.push("The bill status will show as Paid after the next refresh.");
        }

        try {
          await api.post("/notifications", {
            id: `N-PAY-${transactionId}`,
            userId,
            type: "PaymentReceived",
            title: "Payment successful",
            message: `${formatAmount(quote.total)} received for your ${bill.month} bill (${bill.id}) by ${method}. Transaction ID ${transactionId}.`,
            billId: bill.id,
            paymentId: saved.id,
            transactionId,
            isRead: false,
            status: "Unread",
            createdAt: processedAt.toISOString(),
          });
        } catch {
          warnings.push("The payment confirmation notification could not be created.");
        }

        const audited = await audit({
          actorId: userId,
          actorName: input.actorName,
          action: "Payment completed",
          resourceType: "Payment",
          resourceId: saved.id,
          result: "Success",
          details: `${formatAmount(quote.total)} paid for bill ${bill.id} by ${method}. Transaction ${transactionId}.`,
        });
        if (!audited) warnings.push("The audit entry could not be saved.");

        return {
          outcome,
          payment: saved,
          transactionId,
          amount: quote.total,
          method,
          message: "Payment successful. Your bill has been marked as paid.",
          warnings,
        };
      }

      const failureReason = FAILURE_REASONS[method];
      const failed: Payment = {
        id: `PAY-${transactionId}`,
        userId,
        customerId: userId,
        billId: bill.id,
        meterId: bill.meterId,
        amount: quote.total,
        method,
        status: "Failed",
        attemptedAt: processedAt.toISOString(),
        transactionRef: transactionId,
        transactionId,
        failureReason,
        source: "Mock payment gateway",
      };

      let savedAttempt = failed;
      try {
        savedAttempt = (await api.post<Payment>("/payments", failed)).data ?? failed;
      } catch {
        warnings.push("The failed attempt could not be recorded in your payment history.");
      }

      try {
        await api.post("/notifications", {
          id: `N-PAY-${transactionId}`,
          userId,
          type: "PaymentFailed",
          title: "Payment failed",
          message: `Your payment of ${formatAmount(quote.total)} for the ${bill.month} bill (${bill.id}) by ${method} was not completed. ${failureReason}`,
          billId: bill.id,
          paymentId: savedAttempt.id,
          transactionId,
          isRead: false,
          status: "Unread",
          createdAt: processedAt.toISOString(),
        });
      } catch {
        warnings.push("The payment failure notification could not be created.");
      }

      const audited = await audit({
        actorId: userId,
        actorName: input.actorName,
        action: "Payment failed",
        resourceType: "Payment",
        resourceId: savedAttempt.id,
        result: "Failed",
        details: `${formatAmount(quote.total)} for bill ${bill.id} by ${method} was declined (mock gateway). Transaction ${transactionId}.`,
      });
      if (!audited) warnings.push("The audit entry could not be saved.");

      return {
        outcome,
        payment: savedAttempt,
        transactionId,
        amount: quote.total,
        method,
        message: failureReason,
        warnings,
      };
    } finally {
      releaseLock(billId, token);
    }
  }

  return { payBill, isProcessing: (billId: string) => inFlight.has(billId) };
}

export type PaymentService = ReturnType<typeof createPaymentService>;

/** Application-wide service instance (one lock set for the whole tab). */
export const paymentService = createPaymentService();

// ---------------------------------------------------------------------------
// Payment history
// ---------------------------------------------------------------------------

export interface PaymentHistoryItem {
  payment: Payment;
  transactionId: string;
  billNumber: string;
  billingMonth: string;
  timestamp: string;
  successful: boolean;
}

/** The customer's payments (successful and failed), newest first. */
export async function getPaymentHistory(userId: string): Promise<PaymentHistoryItem[]> {
  if (!userId) return [];

  const [paymentResponse, bills] = await Promise.all([
    API.get<Payment[]>("/payments", { params: { userId } }),
    getUserBills(userId),
  ]);

  const billsById = new Map(bills.map((bill) => [bill.id, bill]));

  return onlyOwnedBy(paymentResponse.data, userId)
    .map((payment) => ({
      payment,
      transactionId: transactionIdOf(payment),
      billNumber: payment.billId,
      billingMonth: billsById.get(payment.billId)?.month ?? "Not available",
      timestamp: paymentTimestampOf(payment),
      successful: isSuccessfulPayment(payment),
    }))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.payment.id.localeCompare(a.payment.id));
}
