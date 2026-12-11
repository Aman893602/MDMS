// Payment receipts (PDF) for the End User.
//
// - Only successful payments ("Paid") have a receipt; a failed attempt raises
//   ReceiptUnavailableError.
// - The payment, its bill and its meter must belong to the signed-in
//   customer; anything else is reported as "not found" (browser-side check:
//   JSON Server does not enforce ownership).
// - The PDF is built with jsPDF, which the project already uses for audit
//   exports. It is loaded only when a receipt is downloaded.

import API from "../../../services/http";

import type { Bill } from "./billService";
import type { CustomerMeter } from "./userService";
import { recordEndUserAudit } from "./auditService";
import { assertOwnedBy, RecordNotFoundError } from "./ownership";
import {
  isSuccessfulPayment,
  transactionIdOf,
  type Payment,
} from "./paymentService";

export class ReceiptUnavailableError extends Error {
  constructor() {
    super("A receipt is available only for a successful payment.");
    this.name = "ReceiptUnavailableError";
  }
}

export interface ReceiptSource {
  payment: Payment;
  bill: Bill;
  meter: Pick<CustomerMeter, "meterNumber"> | null;
  customer: { id: string; name: string };
}

export interface ReceiptContent {
  receiptNumber: string;
  transactionId: string;
  customerName: string;
  customerId: string;
  billNumber: string;
  billingMonth: string;
  billingPeriod: string;
  meterNumber: string;
  paymentDate: string;
  method: string;
  amount: string;
  status: string;
  generatedAt: string;
  fileName: string;
}

const isNotFound = (error: unknown) =>
  (error as { response?: { status?: number } })?.response?.status === 404;

const getOrNotFound = async <T,>(url: string, what: string): Promise<T> => {
  try {
    return (await API.get<T>(url)).data;
  } catch (error) {
    if (isNotFound(error)) throw new RecordNotFoundError(what);
    throw error;
  }
};

/** Loads a receipt's records, enforcing ownership and payment success. */
export async function getReceiptSource(
  paymentId: string,
  userId: string
): Promise<ReceiptSource> {
  if (!paymentId || !userId) throw new RecordNotFoundError("Payment");

  const payment = assertOwnedBy(
    await getOrNotFound<Payment>(`/payments/${encodeURIComponent(paymentId)}`, "Payment"),
    userId,
    "Payment"
  );

  if (!isSuccessfulPayment(payment)) {
    throw new ReceiptUnavailableError();
  }

  const bill = assertOwnedBy(
    await getOrNotFound<Bill>(`/bills/${encodeURIComponent(payment.billId)}`, "Bill"),
    userId,
    "Bill"
  );

  const meterId = payment.meterId || bill.meterId;
  const [meter, customer] = await Promise.all([
    meterId
      ? API.get<CustomerMeter>(`/meters/${encodeURIComponent(meterId)}`)
          .then((response) => (String(response.data.userId) === String(userId) ? response.data : null))
          .catch(() => null)
      : Promise.resolve(null),
    API.get<{ id: string; name: string }>(`/users/${encodeURIComponent(userId)}`)
      .then((response) => ({ id: userId, name: response.data.name }))
      .catch(() => ({ id: userId, name: "" })),
  ]);

  return { payment, bill, meter, customer };
}

const IST: Intl.DateTimeFormatOptions = { timeZone: "Asia/Kolkata" };

const formatDate = (dateKey: string) =>
  new Date(`${dateKey.slice(0, 10)}T00:00:00+05:30`).toLocaleDateString("en-IN", {
    ...IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const formatDateTime = (iso: string) =>
  `${new Date(iso).toLocaleString("en-IN", {
    ...IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  })} IST`;

/** Standard PDF fonts have no rupee sign, so amounts are written as INR. */
export const formatReceiptAmount = (amount: number) =>
  `INR ${Number(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const billingPeriodOf = (bill: Bill): string => {
  const match = /^(\d{4})-(\d{2})$/.exec(bill.monthKey ?? "");
  if (!match) return bill.month;
  const lastDay = new Date(Number(match[1]), Number(match[2]), 0).getDate();
  return `${formatDate(`${match[1]}-${match[2]}-01`)} to ${formatDate(
    `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`
  )}`;
};

/** Receipt text from real records only. Throws for a failed payment. */
export function buildReceiptContent(
  source: ReceiptSource,
  generatedAt: Date = new Date()
): ReceiptContent {
  const { payment, bill, meter, customer } = source;

  if (!isSuccessfulPayment(payment)) throw new ReceiptUnavailableError();

  const transactionId = transactionIdOf(payment);

  return {
    receiptNumber: `RCPT-${transactionId}`,
    transactionId,
    customerName: customer.name || "Not available",
    customerId: customer.id,
    billNumber: bill.id,
    billingMonth: bill.month,
    billingPeriod: billingPeriodOf(bill),
    meterNumber: meter?.meterNumber
      ? `${meter.meterNumber} (${payment.meterId || bill.meterId})`
      : payment.meterId || bill.meterId || "Not applicable",
    // Older payments store only the payment date.
    paymentDate: payment.paidAt
      ? formatDateTime(payment.paidAt)
      : payment.paidOn
        ? formatDate(payment.paidOn)
        : "Not available",
    method: payment.method,
    amount: formatReceiptAmount(payment.amount),
    status: "Successful",
    generatedAt: formatDateTime(generatedAt.toISOString()),
    fileName: `MDMS-Receipt-${transactionId.replace(/[^A-Za-z0-9-]/g, "_")}.pdf`,
  };
}

/** Builds the receipt PDF document. */
export async function createReceiptPdf(content: ReceiptContent) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const left = 20;
  const right = pageWidth - 20;

  doc.setProperties({
    title: `MDMS Payment Receipt ${content.transactionId}`,
    subject: "Payment receipt",
    creator: "MDMS",
  });

  // Header band
  doc.setFillColor(8, 124, 74);
  doc.rect(0, 0, pageWidth, 34, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("MDMS", left, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Meter Data Management System", left, 23);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("PAYMENT RECEIPT", right, 16, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(content.receiptNumber, right, 23, { align: "right" });

  // Amount summary
  doc.setTextColor(23, 43, 69);
  doc.setFontSize(10);
  doc.text("Amount paid", left, 48);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(content.amount, left, 57);
  doc.setFillColor(228, 246, 235);
  doc.roundedRect(right - 36, 47, 36, 10, 2, 2, "F");
  doc.setTextColor(22, 128, 74);
  doc.setFontSize(10);
  doc.text(`Status: ${content.status}`, right - 18, 53.5, { align: "center" });

  // Details
  const rows: Array<[string, string]> = [
    ["Receipt number", content.receiptNumber],
    ["Transaction ID", content.transactionId],
    ["Customer name", content.customerName],
    ["Customer ID", content.customerId],
    ["Bill number", content.billNumber],
    ["Billing month", content.billingMonth],
    ["Billing period", content.billingPeriod],
    ["Meter number", content.meterNumber],
    ["Payment date and time", content.paymentDate],
    ["Payment method", content.method],
    ["Amount paid", content.amount],
    ["Payment status", content.status],
  ];

  let y = 72;
  doc.setDrawColor(226, 232, 240);
  for (const [label, value] of rows) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(113, 128, 150);
    doc.text(label, left, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(23, 43, 69);
    doc.text(value, right, y, { align: "right" });
    doc.line(left, y + 3.5, right, y + 3.5);
    y += 10;
  }

  // Footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(135, 148, 165);
  doc.text(
    "This is a computer-generated receipt and does not require a signature.",
    left,
    y + 8
  );
  doc.text(
    "Payments made in MDMS Phase 3 are processed by a mock payment service for demonstration.",
    left,
    y + 13
  );
  doc.text(`Generated on ${content.generatedAt}`, left, y + 18);

  return doc;
}

/** Checks access, builds the PDF and downloads it. */
export async function downloadPaymentReceipt(
  paymentId: string,
  userId: string
): Promise<ReceiptContent> {
  const source = await getReceiptSource(paymentId, userId);
  const content = buildReceiptContent(source);
  const doc = await createReceiptPdf(content);

  doc.save(content.fileName);

  await recordEndUserAudit({
    actorId: userId,
    action: "Receipt downloaded",
    resourceType: "Payment",
    resourceId: source.payment.id,
    result: "Success",
    details: `Receipt ${content.receiptNumber} for bill ${content.billNumber}.`,
  });

  return content;
}
