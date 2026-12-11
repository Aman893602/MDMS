import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGet } = vi.hoisted(() => ({ apiGet: vi.fn() }));
vi.mock('../../../services/http', () => ({ default: { get: apiGet, patch: vi.fn(), post: vi.fn() } }));

import { getUserAlerts } from './alertService';
import { getBillDetails } from './billDetailsService';
import { getUserBills, getUserBillsPage } from './billService';
import { buildMeterStatusRows, getUserDailyConsumption } from './consumptionService';
import { getUserNotifications } from './notificationService';
import { RecordNotFoundError, assertOwnedBy, onlyOwnedBy } from './ownership';
import { getUserMeters } from './userService';

beforeEach(() => {
  apiGet.mockReset();
});

describe('ownership guards', () => {
  it('returns owned records and hides records of other customers', () => {
    expect(assertOwnedBy({ id: 'B1', userId: 'C002' }, 'C002')).toEqual({ id: 'B1', userId: 'C002' });
    expect(() => assertOwnedBy({ id: 'B2', userId: 'C003' }, 'C002', 'Bill')).toThrow(RecordNotFoundError);
    expect(() => assertOwnedBy(null, 'C002')).toThrow(RecordNotFoundError);
    expect(() => assertOwnedBy({ userId: 'C002' }, '')).toThrow(RecordNotFoundError);
    expect(onlyOwnedBy([{ userId: 'C002' }, { userId: 'C003' }], 'C002')).toEqual([{ userId: 'C002' }]);
  });
});

describe('Bill Details access', () => {
  it('reports another customer\'s bill as not found and never loads its readings', async () => {
    apiGet.mockResolvedValueOnce({ data: { id: 'B-C003-2026-11', userId: 'C003', meterId: 'M0004' } });

    await expect(getBillDetails('B-C003-2026-11', 'C002')).rejects.toBeInstanceOf(RecordNotFoundError);
    expect(apiGet).toHaveBeenCalledTimes(1);
  });

  it('requests only the bill\'s own days and the owner\'s meter', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url === '/bills/B-C002-2026-11') return { data: { id: 'B-C002-2026-11', userId: 'C002', meterId: 'M0003' } };
      if (url === '/billDays') return { data: [
        { id: 'd2', billId: 'B-C002-2026-11', userId: 'C002', date: '2026-11-02', reading: 20, units: 2, cost: 1 },
        { id: 'd1', billId: 'B-C002-2026-11', userId: 'C002', date: '2026-11-01', reading: 18, units: 3, cost: 1 },
        { id: 'x', billId: 'B-C002-2026-11', userId: 'C009', date: '2026-11-03', reading: 99, units: 9, cost: 9 },
      ] };
      if (url === '/meters/M0003') return { data: { id: 'M0003', userId: 'C002', meterNumber: 'ESY-3', status: 'Active' } };
      throw new Error(url);
    });

    const details = await getBillDetails('B-C002-2026-11', 'C002');

    expect(apiGet).toHaveBeenCalledWith('/billDays', { params: { billId: 'B-C002-2026-11' } });
    expect(details.readings.map((row) => row.id)).toEqual(['d1', 'd2']);
    expect(details.meter?.meterNumber).toBe('ESY-3');
  });

  it('does not show a meter that belongs to someone else', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url.startsWith('/bills/')) return { data: { id: 'B1', userId: 'C002', meterId: 'M0099' } };
      if (url === '/billDays') return { data: [] };
      return { data: { id: 'M0099', userId: 'C099', meterNumber: 'ESY-99' } };
    });

    expect((await getBillDetails('B1', 'C002')).meter).toBeNull();
  });
});

describe('scoped End User queries', () => {
  const foreign = { userId: 'C099', id: 'F', date: '2026-12-01', createdAt: '2026-12-01', dueDate: '2026-12-10' };
  const own = { userId: 'C002', id: 'O', date: '2026-12-01', createdAt: '2026-12-01', dueDate: '2026-12-10' };

  it.each([
    ['/alerts', () => getUserAlerts('C002')],
    ['/notifications', () => getUserNotifications('C002')],
    ['/dailyData', () => getUserDailyConsumption('C002')],
    ['/bills', () => getUserBills('C002')],
  ])('%s is requested for the session customer and filtered to their records', async (url, load) => {
    apiGet.mockResolvedValueOnce({ data: [own, foreign] });

    const result = await load();

    expect(apiGet).toHaveBeenCalledWith(url, { params: { userId: 'C002' } });
    expect(result.map((item: { id: string }) => item.id)).toEqual(['O']);
  });

  it('meters and paginated bills are scoped to the session customer', async () => {
    apiGet.mockResolvedValueOnce({ data: [{ ...own, meterNumber: 'A' }, { ...foreign, meterNumber: 'B' }] });
    expect((await getUserMeters('C002')).map((meter) => meter.id)).toEqual(['O']);

    apiGet.mockResolvedValueOnce({ data: { data: [own, foreign], items: 2, pages: 1, first: 1, last: 1, next: null, prev: null } });
    const page = await getUserBillsPage({ userId: 'C002' });
    expect(apiGet.mock.calls[1][1].params.userId).toBe('C002');
    expect(page.data.map((bill) => bill.id)).toEqual(['O']);
  });
});

describe('Meter Data: reading-to-meter association', () => {
  const meters = [
    { id: 'M0006', meterNumber: 'ESY-6', userId: 'C005', status: 'Active', lastSynced: '2026-12-09T10:00:00Z' },
    { id: 'M0007', meterNumber: 'ESY-7', userId: 'C005', status: 'Maintenance', lastReading: 500, lastReadingDate: '2026-11-25' },
  ];
  const rows = [
    { id: '1', billId: '', userId: 'C005', meterId: 'M0006', date: '2026-12-08', reading: 100, units: 10, cost: 0, notes: '' },
    { id: '2', billId: '', userId: 'C005', meterId: 'M0006', date: '2026-12-09', reading: 112, units: 12, cost: 0, notes: '' },
    { id: '3', billId: '', userId: 'C005', meterId: 'M0099', date: '2026-12-09', reading: 9999, units: 99, cost: 0, notes: '' },
  ];

  it('uses only each meter\'s own readings for latest and previous values', () => {
    const [m6, m7] = buildMeterStatusRows(meters, rows, null);

    expect(m6).toMatchObject({ meterNumber: 'ESY-6', latestReading: 112, previousReading: 100, consumption: 12, readingDate: '2026-12-09', lastSynced: '2026-12-09T10:00:00Z' });
    // No readings of its own: falls back to the meter record, never another meter's rows
    expect(m7).toMatchObject({ status: 'Maintenance', latestReading: 500, previousReading: null, consumption: null, readingDate: '2026-11-25' });
  });

  it('uses the live reading of today when the simulator is running', () => {
    const [m6] = buildMeterStatusRows(meters, rows, {
      userId: 'C005',
      generatedAt: '2026-12-10T01:00:00Z',
      meters: [{ meterId: 'M0006', active: true, register: 112.4, lastSynced: '2026-12-10T01:00:00Z', today: { date: '2026-12-10', units: 0.4, reading: 112.4 }, hours: [] }],
    });

    expect(m6).toMatchObject({ latestReading: 112.4, previousReading: 112, consumption: 0.4, readingTimestamp: '2026-12-10T01:00:00Z', lastSynced: '2026-12-10T01:00:00Z' });
  });
});
