import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGet, liveGet } = vi.hoisted(() => ({ apiGet: vi.fn(), liveGet: vi.fn() }));

vi.mock('../../../services/http', () => ({ default: { get: apiGet, patch: vi.fn(), post: vi.fn() } }));
vi.mock('axios', () => ({
  default: {
    create: () => ({ get: liveGet }),
    isCancel: (error: unknown) => (error as { name?: string })?.name === 'CanceledError',
  },
}));

import {
  buildHourlyChart,
  buildMonthlyChart,
  buildWeeklyChart,
  buildYearlyChart,
  getDashboardData,
  groupByDate,
  mergeLiveReadings,
  type HourlyReading,
} from './DashboardService';
import { RecordNotFoundError } from './ownership';
import type { DailyReading, LiveReadingsResponse } from '../types/dashboard';

const daily = (meterId: string, date: string, units: number, userId = 'C005'): DailyReading => ({
  id: `${meterId}-${date}`, userId, meterId, billId: '', date, reading: 1000, units,
});
const hourly = (meterId: string, date: string, hour: string, units: number, userId = 'C005'): HourlyReading => ({
  id: `${meterId}-${date}-${hour}`, userId, meterId, date, hour, reading: 1000, units,
});

describe('chart grouping', () => {
  it('adds all of a customer\'s meters into one value per hour on the latest day', () => {
    const chart = buildHourlyChart([
      hourly('M0006', '2026-12-09', '23:00', 5),
      hourly('M0006', '2026-12-10', '00:00', 0.4),
      hourly('M0007', '2026-12-10', '00:00', 0.6),
      hourly('M0007', '2026-12-10', '01:00', 0.25),
    ]);

    expect(chart).toEqual([
      { label: '00:00', units: 1 },
      { label: '01:00', units: 0.25 },
    ]);
  });

  it('groups daily readings across meters by date, week, month and year', () => {
    const grouped = groupByDate([
      daily('M0006', '2026-12-01', 10),
      daily('M0007', '2026-12-01', 2.5),
      daily('M0006', '2026-12-08', 4),
      daily('M0006', '2026-11-30', 7),
    ]);
    const reference = new Date('2026-12-08T12:00:00');

    expect(grouped.get('2026-12-01')).toBe(12.5);

    const weekly = buildWeeklyChart(grouped, reference);
    expect(weekly).toHaveLength(7);
    expect(weekly[0].units).toBe(0); // 2 Dec
    expect(weekly[6].units).toBe(4); // 8 Dec

    const monthly = buildMonthlyChart(grouped, reference);
    expect(monthly.map((point) => point.units)).toEqual([12.5, 4, 0, 0, 0]);

    const yearly = buildYearlyChart(grouped, reference);
    expect(yearly).toHaveLength(12);
    expect(yearly[10].units).toBe(7); // November
    expect(yearly[11].units).toBe(16.5); // December
  });
});

describe('mergeLiveReadings', () => {
  it('replaces saved rows of the same meter and period instead of double counting', () => {
    const live: LiveReadingsResponse = {
      userId: 'C005',
      generatedAt: '2026-12-10T01:00:00Z',
      meters: [{
        meterId: 'M0006', active: true, register: 1001.2, lastSynced: '2026-12-10T01:00:00Z',
        today: { date: '2026-12-10', units: 1.2, reading: 1001.2 },
        hours: [{ date: '2026-12-10', hour: '00:00', units: 0.9, reading: 1000.9 }],
      }],
    };

    const merged = mergeLiveReadings(
      'C005',
      [daily('M0006', '2026-12-10', 0.5), daily('M0007', '2026-12-10', 0.3)],
      [hourly('M0006', '2026-12-10', '00:00', 0.4)],
      live
    );

    expect(merged.readings).toHaveLength(2);
    expect(merged.readings.find((row) => row.meterId === 'M0006')?.units).toBe(1.2);
    expect(merged.readings.find((row) => row.meterId === 'M0007')?.units).toBe(0.3);
    expect(merged.hourlyReadings).toHaveLength(1);
    expect(merged.hourlyReadings[0]).toMatchObject({ meterId: 'M0006', userId: 'C005', units: 0.9 });
  });
});

describe('getDashboardData - customer data isolation', () => {
  const routes: Record<string, unknown> = {};

  beforeEach(() => {
    apiGet.mockReset();
    liveGet.mockReset();
    Object.assign(routes, {
      '/users/C005': { id: 'C005', name: 'Customer Five', email: 'c5@mdms.demo', zoneId: 'Z001', role: 'Customer' },
      '/users/ZA001': { id: 'ZA001', name: 'Zone Admin', email: 'za@mdms.demo', zoneId: 'Z001', role: 'ZoneAdmin' },
      '/zones/Z001': { id: 'Z001', name: 'Mangalore North' },
      // A misbehaving API returning another customer's records must not leak
      '/meters': [
        { id: 'M0006', meterNumber: 'ESY-6', userId: 'C005', status: 'Active' },
        { id: 'M0007', meterNumber: 'ESY-7', userId: 'C005', status: 'Active' },
        { id: 'M0099', meterNumber: 'ESY-99', userId: 'C099', status: 'Active' },
      ],
      '/bills': [
        { id: 'B-C005-2026-11', userId: 'C005', meterId: 'M0006', month: 'November 2026', amount: 100, dueDate: '2026-12-10', status: 'Pending' },
        { id: 'B-C099-2026-11', userId: 'C099', meterId: 'M0099', month: 'November 2026', amount: 999, dueDate: '2026-12-10', status: 'Pending' },
      ],
      '/payments': [{ id: 'P-C099', userId: 'C099', billId: 'x', amount: 5, paidOn: '2026-12-01', status: 'Paid' }],
      '/dailyData': [daily('M0006', '2026-12-09', 6), daily('M0007', '2026-12-09', 4), daily('M0099', '2026-12-09', 50, 'C099')],
      '/hourlyReadings': [hourly('M0006', '2026-12-09', '10:00', 1), hourly('M0099', '2026-12-09', '10:00', 9, 'C099')],
      '/notifications': [
        { id: 'N1', userId: 'C005', isRead: false, createdAt: '2026-12-01' },
        { id: 'N2', userId: 'C005', isRead: true, createdAt: '2026-12-02' },
        { id: 'N3', userId: 'C099', isRead: false, createdAt: '2026-12-03' },
      ],
      '/alerts': [
        { id: 'A1', userId: 'C005', status: 'Open', title: 'High usage', createdAt: '2026-12-01' },
        { id: 'A2', userId: 'C005', status: 'Resolved', title: 'Old', createdAt: '2026-11-01' },
        { id: 'A3', userId: 'C099', status: 'Open', title: 'Not yours', createdAt: '2026-12-01' },
      ],
    });
    apiGet.mockImplementation(async (url: string) => {
      if (!(url in routes)) throw new Error(`Unexpected request ${url}`);
      return { data: routes[url] };
    });
  });

  it('returns only the logged-in customer\'s records and aggregates both meters', async () => {
    liveGet.mockRejectedValue(new Error('simulator not running'));

    const data = await getDashboardData('C005');

    expect(data.meters.map((meter) => meter.id)).toEqual(['M0006', 'M0007']);
    expect(data.bills.map((bill) => bill.id)).toEqual(['B-C005-2026-11']);
    expect(data.payments).toEqual([]);
    expect(data.readings.every((row) => row.userId === 'C005')).toBe(true);
    expect(data.latestDailyTotal).toBe(10);
    expect(data.chart.hourly).toEqual([{ label: '10:00', units: 1 }]);
    expect(data.unreadNotifications).toBe(1);
    expect(data.openAlerts?.map((alert) => alert.id)).toEqual(['A1']);
    expect(data.liveFeed).toBe(false);

    // Every request is scoped to the session customer
    for (const [url, config] of apiGet.mock.calls) {
      if (!String(url).startsWith('/users/') && !String(url).startsWith('/zones/')) {
        expect(config.params.userId).toBe('C005');
      }
    }
  });

  it('ignores live readings for another customer or for meters the customer does not own', async () => {
    liveGet.mockResolvedValueOnce({
      data: {
        userId: 'C005',
        generatedAt: '2026-12-10T01:00:00Z',
        meters: [
          { meterId: 'M0099', active: true, register: 1, lastSynced: '2026-12-10T01:00:00Z', today: { date: '2026-12-10', units: 80, reading: 1 }, hours: [] },
        ],
      },
    });

    const data = await getDashboardData('C005');

    expect(data.readings.some((row) => row.meterId === 'M0099')).toBe(false);
    expect(data.latestDailyTotal).toBe(10);

    liveGet.mockResolvedValueOnce({ data: { userId: 'C099', generatedAt: '', meters: [] } });
    expect((await getDashboardData('C005')).liveFeed).toBe(false);
  });

  it('refuses to build an End User dashboard for a non-customer account', async () => {
    await expect(getDashboardData('ZA001')).rejects.toBeInstanceOf(RecordNotFoundError);
  });
});
