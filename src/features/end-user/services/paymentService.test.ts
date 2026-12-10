import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGet } = vi.hoisted(() => ({ apiGet: vi.fn() }));
vi.mock('../../../services/http', () => ({ default: { get: apiGet, patch: vi.fn(), post: vi.fn() } }));

import type { Bill } from './billService';
import { RecordNotFoundError } from './ownership';
import type { recordEndUserAudit } from './auditService';
import {
  PAYMENT_METHODS,
  PaymentError,
  createPaymentService,
  generateTransactionId,
  getPaymentHistory,
  quoteBill,
  readMockGatewayConfig,
  type Payment,
} from './paymentService';

// Minimal in-memory JSON Server: GET/POST/PATCH on the collections used.
type Row = Record<string, unknown> & { id: string };
function fakeServer(seed: { bills?: Row[]; payments?: Row[] } = {}) {
  const tables: Record<string, Row[]> = {
    bills: seed.bills ?? [],
    payments: seed.payments ?? [],
    notifications: [],
    auditLogs: [],
  };
  const notFound = () => Object.assign(new Error('Not found'), { response: { status: 404 } });
  const parse = (url: string) => {
    const [, collection, id] = url.split('/');
    return { collection, id: id ? decodeURIComponent(id) : undefined };
  };
  const api = {
    get: vi.fn(async (url: string, config?: { params?: Record<string, unknown> }) => {
      const { collection, id } = parse(url);
      const rows = tables[collection] ?? [];
      if (id) {
        const row = rows.find((item) => item.id === id);
        if (!row) throw notFound();
        return { data: structuredClone(row) };
      }
      const params = config?.params ?? {};
      return {
        data: structuredClone(
          rows.filter((row) => Object.entries(params).every(([key, value]) => String(row[key]) === String(value)))
        ),
      };
    }),
    post: vi.fn(async (url: string, body: Row) => {
      const { collection } = parse(url);
      tables[collection].push(structuredClone(body));
      return { data: structuredClone(body) };
    }),
    patch: vi.fn(async (url: string, body: Record<string, unknown>) => {
      const { collection, id } = parse(url);
      const row = tables[collection].find((item) => item.id === id);
      if (!row) throw notFound();
      Object.assign(row, body);
      return { data: structuredClone(row) };
    }),
  };
  return { api, tables };
}

const legacyBill = (overrides: Partial<Bill> = {}): Row => ({
  id: 'B-C002-2026-11', userId: 'C002', meterId: 'M0003', month: 'November 2026', monthKey: '2026-11',
  amount: 2629, units: 326.95, dueDate: '2026-12-10', status: 'Pending', tariffType: 'legacy',
  energyCharge: null, fixedCharge: null, tax: null, lateFee: null, ...overrides,
});

const officialBill = (overrides: Partial<Bill> = {}): Row => ({
  id: 'B-C002-2026-12', userId: 'C002', meterId: 'M0003', month: 'December 2026', monthKey: '2026-12',
  amount: 1276.8, units: 256, dueDate: '2027-01-12', status: 'Pending', tariffType: 'official',
  energyCharge: 1166, fixedCharge: 50, tax: 60.8, lateFee: 0, ...overrides,
});

const auditMock = () => vi.fn<typeof recordEndUserAudit>(async () => true);

const NOW = new Date('2026-12-10T10:30:00+05:30');
let sequence = 0;

function service(server: ReturnType<typeof fakeServer>, extra: Parameters<typeof createPaymentService>[0] = {}) {
  return createPaymentService({
    api: server.api as never,
    config: { successRate: 0.85, delayMs: 0 },
    sleep: async () => {},
    now: () => NOW,
    createTransactionId: () => `MOCKTXN-TEST-${++sequence}`,
    lockStore: null,
    audit: auditMock(),
    ...extra,
  });
}

beforeEach(() => {
  sequence = 0;
  apiGet.mockReset();
});

describe('mock payment - success', () => {
  it('saves a successful payment, marks the bill Paid, notifies the customer and audits it', async () => {
    const server = fakeServer({ bills: [legacyBill()] });
    const audit = auditMock();
    const result = await service(server, { audit }).payBill({
      billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success', actorName: 'Customer Two',
    });

    expect(result.outcome).toBe('success');
    expect(result.transactionId).toBe('MOCKTXN-TEST-1');
    expect(result.amount).toBe(2629);
    expect(result.warnings).toEqual([]);

    expect(server.tables.payments).toHaveLength(1);
    expect(server.tables.payments[0]).toMatchObject({
      id: 'PAY-MOCKTXN-TEST-1', transactionId: 'MOCKTXN-TEST-1', transactionRef: 'MOCKTXN-TEST-1',
      billId: 'B-C002-2026-11', userId: 'C002', customerId: 'C002', meterId: 'M0003',
      amount: 2629, method: 'UPI', status: 'Paid', paidOn: '2026-12-10', paidAt: NOW.toISOString(),
    });
    expect(server.tables.bills[0].status).toBe('Paid');
    // The bill amount is never changed
    expect(server.tables.bills[0].amount).toBe(2629);
    expect(server.tables.notifications).toEqual([
      expect.objectContaining({ userId: 'C002', type: 'PaymentReceived', billId: 'B-C002-2026-11', transactionId: 'MOCKTXN-TEST-1', isRead: false }),
    ]);
    expect(audit.mock.calls.map(([entry]) => [entry.action, entry.result])).toEqual([
      ['Payment initiated', 'Success'],
      ['Payment completed', 'Success'],
    ]);
  });
});

describe('mock payment - failure and retry', () => {
  it('records the failed attempt but leaves the bill unpaid with no successful payment', async () => {
    const server = fakeServer({ bills: [legacyBill()] });
    const audit = auditMock();
    const result = await service(server, { audit }).payBill({
      billId: 'B-C002-2026-11', userId: 'C002', method: 'Credit Card', outcome: 'failure',
    });

    expect(result.outcome).toBe('failure');
    expect(result.message).toMatch(/declined/);
    expect(server.tables.bills[0].status).toBe('Pending');
    expect(server.tables.payments).toEqual([expect.objectContaining({ status: 'Failed', method: 'Credit Card', billId: 'B-C002-2026-11' })]);
    expect(server.tables.payments.some((payment) => payment.status === 'Paid')).toBe(false);
    expect(server.tables.notifications[0]).toMatchObject({ type: 'PaymentFailed', userId: 'C002' });
    expect(audit.mock.calls.at(-1)?.[0]).toMatchObject({ action: 'Payment failed', result: 'Failed' });
  });

  it('allows a retry after a failure and the retry can succeed', async () => {
    const server = fakeServer({ bills: [legacyBill()] });
    const payments = service(server);

    await payments.payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'failure' });
    const retry = await payments.payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'Net Banking', outcome: 'success' });

    expect(retry.outcome).toBe('success');
    expect(server.tables.payments.map((payment) => payment.status)).toEqual(['Failed', 'Paid']);
    expect(server.tables.bills[0].status).toBe('Paid');
  });

  it('decides the outcome from the configured success rate when not forced', async () => {
    const always = await service(fakeServer({ bills: [legacyBill()] }), { random: () => 0.84 })
      .payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI' });
    const never = await service(fakeServer({ bills: [legacyBill()] }), { random: () => 0.85 })
      .payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI' });
    const forced = await service(fakeServer({ bills: [legacyBill()] }), { random: () => 0, config: { successRate: 1, delayMs: 0, forcedOutcome: 'failure' } })
      .payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI' });

    expect([always.outcome, never.outcome, forced.outcome]).toEqual(['success', 'failure', 'failure']);
  });
});

describe('transaction IDs', () => {
  it('generates unique IDs', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => generateTransactionId(NOW)));
    expect(ids.size).toBe(2000);
    for (const id of ids) expect(id).toMatch(/^MOCKTXN-\d{14}-[A-Z2-9]{10}$/);
  });
});

describe('duplicate payment prevention', () => {
  it('processes only one payment when Pay Now is triggered repeatedly', async () => {
    const server = fakeServer({ bills: [legacyBill()] });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const payments = service(server, { sleep: () => gate });

    const first = payments.payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' });
    const second = payments.payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' });

    await expect(second).rejects.toMatchObject({ code: 'IN_PROGRESS' });
    expect(payments.isProcessing('B-C002-2026-11')).toBe(true);
    release();
    await expect(first).resolves.toMatchObject({ outcome: 'success' });
    expect(server.tables.payments.filter((payment) => payment.status === 'Paid')).toHaveLength(1);
    expect(payments.isProcessing('B-C002-2026-11')).toBe(false);
  });

  it('blocks a payment that another window is already processing (shared lock)', async () => {
    const store = new Map<string, string>();
    const lockStore = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key) };
    const server = fakeServer({ bills: [legacyBill()] });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });

    const tabOne = service(server, { lockStore, sleep: () => gate });
    const tabTwo = service(server, { lockStore });
    const first = tabOne.payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' });

    await expect(tabTwo.payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' }))
      .rejects.toMatchObject({ code: 'IN_PROGRESS' });
    release();
    await first;
    expect(store.size).toBe(0);
    expect(server.tables.payments).toHaveLength(1);
  });

  it('refuses a bill that already has a successful payment and corrects its status', async () => {
    const server = fakeServer({
      bills: [legacyBill({ status: 'Overdue' })],
      payments: [{ id: 'P-C002-2026-11', userId: 'C002', billId: 'B-C002-2026-11', amount: 2629, method: 'UPI', status: 'Paid', paidOn: '2026-12-01', transactionRef: 'TXN1' }],
    });
    const audit = auditMock();

    await expect(service(server, { audit }).payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' }))
      .rejects.toMatchObject({ code: 'ALREADY_PAID' });
    expect(server.tables.payments).toHaveLength(1);
    expect(server.tables.bills[0].status).toBe('Paid');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'Duplicate payment blocked', result: 'Failed' }));
  });

  it('does not save a payment if the bill was paid while the payment was processing', async () => {
    const server = fakeServer({ bills: [legacyBill()] });
    const payments = service(server, {
      sleep: async () => { server.tables.bills[0].status = 'Paid'; },
    });

    await expect(payments.payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' }))
      .rejects.toMatchObject({ code: 'ALREADY_PAID' });
    expect(server.tables.payments).toHaveLength(0);
  });

  it('does not block a retry after a failed attempt', async () => {
    const server = fakeServer({
      bills: [legacyBill()],
      payments: [{ id: 'PAY-OLD', userId: 'C002', billId: 'B-C002-2026-11', amount: 2629, method: 'UPI', status: 'Failed' }],
    });
    await expect(service(server).payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' }))
      .resolves.toMatchObject({ outcome: 'success' });
  });
});

describe('paid bills and access', () => {
  it('cannot pay a bill that is already Paid', async () => {
    const server = fakeServer({ bills: [legacyBill({ status: 'Paid' })] });
    const error = await service(server).payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' }).catch((caught) => caught);

    expect(error).toBeInstanceOf(PaymentError);
    expect(error.code).toBe('ALREADY_PAID');
    expect(server.tables.payments).toHaveLength(0);
  });

  it('cannot pay another customer\'s bill (reported as not found)', async () => {
    const server = fakeServer({ bills: [legacyBill({ userId: 'C003' })] });
    await expect(service(server).payBill({ billId: 'B-C002-2026-11', userId: 'C002', method: 'UPI', outcome: 'success' }))
      .rejects.toBeInstanceOf(RecordNotFoundError);
    expect(server.tables.payments).toHaveLength(0);
    expect(server.tables.bills[0].status).toBe('Pending');
  });
});

describe('payment method selection', () => {
  it('supports UPI, Debit Card, Credit Card and Net Banking and saves the chosen method', async () => {
    expect(PAYMENT_METHODS).toEqual(['UPI', 'Debit Card', 'Credit Card', 'Net Banking']);
    for (const method of PAYMENT_METHODS) {
      const server = fakeServer({ bills: [legacyBill()] });
      await service(server).payBill({ billId: 'B-C002-2026-11', userId: 'C002', method, outcome: 'success' });
      expect(server.tables.payments[0].method).toBe(method);
    }
  });

  it('rejects a missing or unknown method without contacting the server', async () => {
    const server = fakeServer({ bills: [legacyBill()] });
    for (const method of ['', 'Bitcoin']) {
      await expect(service(server).payBill({ billId: 'B-C002-2026-11', userId: 'C002', method }))
        .rejects.toMatchObject({ code: 'INVALID_METHOD' });
    }
    expect(server.api.get).not.toHaveBeenCalled();
  });
});

describe('payable amount', () => {
  it('adds the official late fee after the due date and pays that total', async () => {
    const overdue = officialBill({ dueDate: '2026-12-05', status: 'Overdue' });
    const quote = quoteBill(overdue as unknown as Bill, NOW);
    expect(quote).toMatchObject({ tariff: 'official', originalAmount: 1276.8, lateFee: 25, total: 1301.8 });

    const server = fakeServer({ bills: [overdue] });
    const result = await service(server).payBill({ billId: 'B-C002-2026-12', userId: 'C002', method: 'UPI', outcome: 'success' });
    expect(result.amount).toBe(1301.8);
    expect(server.tables.payments[0].amount).toBe(1301.8);
  });

  it('has no late fee before the due date', () => {
    expect(quoteBill(officialBill() as unknown as Bill, NOW)).toMatchObject({ lateFee: 0, total: 1276.8 });
  });

  it('keeps the stored amount of a legacy bill, even when overdue', () => {
    expect(quoteBill(legacyBill({ status: 'Overdue', dueDate: '2026-01-10' }) as unknown as Bill, NOW))
      .toMatchObject({ tariff: 'legacy', originalAmount: 2629, lateFee: null, total: 2629 });
  });
});

describe('gateway configuration', () => {
  it('reads and clamps the development settings', () => {
    expect(readMockGatewayConfig({})).toEqual({ successRate: 0.85, delayMs: 1500, forcedOutcome: undefined });
    expect(readMockGatewayConfig({ VITE_MOCK_PAYMENT_SUCCESS_RATE: '2', VITE_MOCK_PAYMENT_DELAY_MS: '0', VITE_MOCK_PAYMENT_OUTCOME: 'Failure' }))
      .toEqual({ successRate: 1, delayMs: 0, forcedOutcome: 'failure' });
  });
});

describe('payment history', () => {
  it('lists only the customer\'s payments, newest first, with bill months', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url === '/payments') return { data: [
        { id: 'P-C002-2026-10', userId: 'C002', billId: 'B-C002-2026-10', amount: 2580, method: 'Net Banking', status: 'Paid', paidOn: '2026-11-07', transactionRef: 'TXN20261002' },
        { id: 'PAY-MOCKTXN-1', userId: 'C002', billId: 'B-C002-2026-11', amount: 2629, method: 'UPI', status: 'Failed', attemptedAt: '2026-12-10T05:00:00.000Z', transactionId: 'MOCKTXN-1' },
        { id: 'P-C003-2026-10', userId: 'C003', billId: 'B-C003-2026-10', amount: 999, method: 'UPI', status: 'Paid', paidOn: '2026-11-08' },
      ] as Payment[] };
      if (url === '/bills') return { data: [
        { id: 'B-C002-2026-10', userId: 'C002', month: 'October 2026' },
        { id: 'B-C002-2026-11', userId: 'C002', month: 'November 2026' },
      ] };
      throw new Error(url);
    });

    const history = await getPaymentHistory('C002');

    expect(apiGet).toHaveBeenCalledWith('/payments', { params: { userId: 'C002' } });
    expect(history.map((item) => [item.transactionId, item.billingMonth, item.successful])).toEqual([
      ['MOCKTXN-1', 'November 2026', false],
      ['TXN20261002', 'October 2026', true],
    ]);
  });
});
