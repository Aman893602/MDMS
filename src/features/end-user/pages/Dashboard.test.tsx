import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getDashboardData } = vi.hoisted(() => ({ getDashboardData: vi.fn() }));

vi.mock('../services/DashboardService', () => ({ getDashboardData }));
vi.mock('../../auth/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'C005', name: 'Customer Five', role: 'user' } }),
}));

import Dashboard from './Dashboard';
import type { DashboardData } from '../services/DashboardService';

const dashboardData = (latestDailyTotal: number): DashboardData => ({
  user: { id: 'C005', name: 'Customer Five', email: 'c5@mdms.demo', zoneId: 'Z001', role: 'Customer' },
  zone: { id: 'Z001', name: 'Mangalore North' },
  meter: { id: 'M0006', meterNumber: 'ESY-6', userId: 'C005', status: 'Active' },
  meters: [
    { id: 'M0006', meterNumber: 'ESY-6', userId: 'C005', status: 'Active' },
    { id: 'M0007', meterNumber: 'ESY-7', userId: 'C005', status: 'Active' },
  ],
  bills: [],
  payments: [],
  readings: [],
  chart: { hourly: [], weekly: [], monthly: [], yearly: [] },
  latestDailyTotal,
  latestReadingDate: '2026-12-10',
  lastSynced: '2026-12-10T01:00:00Z',
  liveFeed: true,
  unreadNotifications: 3,
  openAlerts: [],
});

const renderDashboard = () =>
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  );

// Let pending promises settle inside act()
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  vi.useFakeTimers();
  getDashboardData.mockReset();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('End User dashboard live synchronization', () => {
  it('refreshes about every 10 seconds and shows the newest values', async () => {
    getDashboardData
      .mockResolvedValueOnce(dashboardData(1.2))
      .mockResolvedValueOnce(dashboardData(3.4));

    renderDashboard();
    await flush();

    expect(getDashboardData).toHaveBeenCalledTimes(1);
    expect(getDashboardData).toHaveBeenLastCalledWith('C005', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(screen.getAllByText(/1\.2/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Notifications \(3 unread\)/)).toBeInTheDocument();
    expect(screen.getByText('2/2')).toBeInTheDocument();

    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    await flush();

    expect(getDashboardData).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText(/3\.4/).length).toBeGreaterThan(0);
  });

  it('never starts a new request while one is still in flight', async () => {
    let resolveSecond: (value: DashboardData) => void = () => {};
    getDashboardData
      .mockResolvedValueOnce(dashboardData(1))
      .mockImplementationOnce(() => new Promise<DashboardData>((resolve) => { resolveSecond = resolve; }))
      .mockResolvedValue(dashboardData(2));

    renderDashboard();
    await flush();

    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(getDashboardData).toHaveBeenCalledTimes(2);

    // The second request is still pending: no further requests are made
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(getDashboardData).toHaveBeenCalledTimes(2);

    await act(async () => { resolveSecond(dashboardData(5)); });
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(getDashboardData).toHaveBeenCalledTimes(3);
  });

  it('keeps the last data when a refresh fails and shows it is retrying', async () => {
    getDashboardData
      .mockResolvedValueOnce(dashboardData(1.2))
      .mockRejectedValueOnce(new Error('JSON Server down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderDashboard();
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    await flush();

    expect(screen.getByText(/retrying/)).toBeInTheDocument();
    expect(screen.getAllByText(/1\.2/).length).toBeGreaterThan(0);
  });

  it('stops polling and aborts the request when the page unmounts', async () => {
    let signal: AbortSignal | undefined;
    getDashboardData.mockResolvedValueOnce(dashboardData(1)).mockImplementationOnce(
      (_userId: string, options: { signal: AbortSignal }) => {
        signal = options.signal;
        return new Promise(() => {});
      }
    );

    const view = renderDashboard();
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(getDashboardData).toHaveBeenCalledTimes(2);

    view.unmount();
    expect(signal?.aborted).toBe(true);

    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(getDashboardData).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});
