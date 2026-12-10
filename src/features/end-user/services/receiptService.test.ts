import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGet, apiPost } = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn() }));
vi.mock('../../../services/http', () => ({ default: { get: apiGet, patch: vi.fn(), post: apiPost } }));

import { RecordNotFoundError } from './ownership';
import {
  ReceiptUnavailableError,
  buildReceiptContent,
  createReceiptPdf,
  getReceiptSource,
  type ReceiptSource,
} from './receiptService';

const records: Record<string, unknown> = {
  '/payments/PAY-OK': { id: 'PAY-OK', userId: 'C002', billId: 'B-C002-2026-11', meterId: 'M0003', amount: 2629, method: 'UPI', status: 'Paid', paidOn: '2026-12-10', paidAt: '2026-12-10T05:00:00.000Z', transactionId: 'MOCKTXN-20261210103000-ABCDEFGHJK' },
  '/payments/PAY-FAILED': { id: 'PAY-FAILED', userId: 'C002', billId: 'B-C002-2026-11', amount: 2629, method: 'UPI', status: 'Failed', transactionId: 'MOCKTXN-F' },
  '/payments/P-C003-2026-10': { id: 'P-C003-2026-10', userId: 'C003', billId: 'B-C003-2026-10', amount: 999, method: 'UPI', status: 'Paid', paidOn: '2026-11-08', transactionRef: 'TXN3' },
  '/bills/B-C002-2026-11': { id: 'B-C002-2026-11', userId: 'C002', meterId: 'M0003', month: 'November 2026', monthKey: '2026-11', amount: 2629, status: 'Paid' },
  '/meters/M0003': { id: 'M0003', userId: 'C002', meterNumber: 'ESY-MTR-10003' },
  '/users/C002': { id: 'C002', name: 'Customer Two' },
};

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiGet.mockImplementation(async (url: string) => {
    if (url in records) return { data: records[url] };
    throw Object.assign(new Error('Not found'), { response: { status: 404 } });
  });
});

describe('receipt access', () => {
  it('loads the payment, bill, meter and customer for the owner of a successful payment', async () => {
    const source = await getReceiptSource('PAY-OK', 'C002');
    expect(source.payment.id).toBe('PAY-OK');
    expect(source.bill.id).toBe('B-C002-2026-11');
    expect(source.meter?.meterNumber).toBe('ESY-MTR-10003');
    expect(source.customer).toEqual({ id: 'C002', name: 'Customer Two' });
  });

  it('refuses a receipt for a failed payment', async () => {
    await expect(getReceiptSource('PAY-FAILED', 'C002')).rejects.toBeInstanceOf(ReceiptUnavailableError);
    expect(apiGet).toHaveBeenCalledTimes(1);
  });

  it('denies another customer\'s receipt without loading its bill', async () => {
    await expect(getReceiptSource('P-C003-2026-10', 'C002')).rejects.toBeInstanceOf(RecordNotFoundError);
    expect(apiGet).toHaveBeenCalledTimes(1);
    await expect(getReceiptSource('DOES-NOT-EXIST', 'C002')).rejects.toBeInstanceOf(RecordNotFoundError);
  });
});

describe('receipt content and PDF', () => {
  const source = (): ReceiptSource => ({
    payment: records['/payments/PAY-OK'] as ReceiptSource['payment'],
    bill: records['/bills/B-C002-2026-11'] as ReceiptSource['bill'],
    meter: { meterNumber: 'ESY-MTR-10003' },
    customer: { id: 'C002', name: 'Customer Two' },
  });

  it('contains every required receipt field from the real records', () => {
    const content = buildReceiptContent(source(), new Date('2026-12-10T06:00:00.000Z'));
    expect(content).toMatchObject({
      receiptNumber: 'RCPT-MOCKTXN-20261210103000-ABCDEFGHJK',
      transactionId: 'MOCKTXN-20261210103000-ABCDEFGHJK',
      customerName: 'Customer Two',
      customerId: 'C002',
      billNumber: 'B-C002-2026-11',
      billingMonth: 'November 2026',
      billingPeriod: '01 Nov 2026 to 30 Nov 2026',
      meterNumber: 'ESY-MTR-10003 (M0003)',
      method: 'UPI',
      amount: 'INR 2,629.00',
      status: 'Successful',
      fileName: 'MDMS-Receipt-MOCKTXN-20261210103000-ABCDEFGHJK.pdf',
    });
    expect(content.paymentDate).toMatch(/10 Dec 2026.*10:30:00.*IST/i);
  });

  it('uses the stored date and reference for older payments', () => {
    const older = { ...source(), payment: { id: 'P-C002-2026-10', userId: 'C002', billId: 'B-C002-2026-11', amount: 2580, method: 'Net Banking', status: 'Paid', paidOn: '2026-11-07', transactionRef: 'TXN20261002' } };
    const content = buildReceiptContent(older);
    expect(content.transactionId).toBe('TXN20261002');
    expect(content.paymentDate).toBe('07 Nov 2026');
  });

  it('never builds a receipt for a failed payment', () => {
    expect(() => buildReceiptContent({ ...source(), payment: { ...source().payment, status: 'Failed' } }))
      .toThrow(ReceiptUnavailableError);
  });

  it('generates a PDF with MDMS branding and the receipt details', async () => {
    const doc = await createReceiptPdf(buildReceiptContent(source()));
    const pdf = doc.output();
    expect(pdf.startsWith('%PDF-')).toBe(true);
    for (const text of ['MDMS', 'PAYMENT RECEIPT', 'MOCKTXN-20261210103000-ABCDEFGHJK', 'Customer Two', 'C002', 'B-C002-2026-11', 'ESY-MTR-10003', 'INR 2,629.00', 'Successful', 'UPI']) {
      expect(pdf).toContain(text);
    }
  });
});
