import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getUserBills, getUserBillsPage, getUserMeters } = vi.hoisted(() => ({
  getUserBills: vi.fn(),
  getUserBillsPage: vi.fn(),
  getUserMeters: vi.fn(),
}));

vi.mock('../services/billService', () => ({ getUserBills, getUserBillsPage }));
vi.mock('../services/userService', () => ({ getUserMeters }));
vi.mock('../../auth/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'C002', name: 'Customer Two', role: 'user' } }),
}));

import Bills from './Bills';
import type { Bill } from '../services/billService';

const legacy: Bill = {
  id: 'B-C002-2026-11', userId: 'C002', meterId: 'M0003', month: 'November 2026', monthKey: '2026-11',
  amount: 2629, units: 317.02, dueDate: '2026-12-10', status: 'Overdue',
  tariffType: 'legacy', energyCharge: null, fixedCharge: null, tax: null, lateFee: null,
};
const official: Bill = {
  id: 'B-C002-2026-12', userId: 'C002', meterId: 'M0003', month: 'December 2026', monthKey: '2026-12',
  amount: 1276.8, units: 256, dueDate: '2099-01-12', status: 'Pending',
  tariffType: 'official', energyCharge: 1166, fixedCharge: 50, tax: 60.8, lateFee: 0,
};

const page = (data: Bill[]) => ({ data, items: data.length, pages: 1, first: 1, last: 1, next: null, prev: null });

const rowFor = (billId: string) => screen.getByText(billId).closest('tr') as HTMLTableRowElement;

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  getUserBills.mockReset().mockResolvedValue([legacy, official]);
  getUserBillsPage.mockReset().mockResolvedValue(page([official, legacy]));
  getUserMeters.mockReset().mockResolvedValue([{ id: 'M0003', meterNumber: 'ESY-MTR-10003', userId: 'C002', status: 'Active' }]);
});

const renderBills = async () => {
  render(<MemoryRouter><Bills /></MemoryRouter>);
  await waitFor(() => expect(screen.getByText('B-C002-2026-11')).toBeInTheDocument());
};

describe('Bills listing - tariff and charge details', () => {
  it('shows legacy bills with a Legacy Tariff badge, N/A breakdown and the unchanged stored total', async () => {
    await renderBills();
    const row = within(rowFor('B-C002-2026-11'));

    expect(row.getByText('Legacy Tariff')).toHaveAttribute('title', expect.stringContaining('previous tariff system'));
    expect(row.getAllByText('N/A')).toHaveLength(4);
    expect(row.queryByText('₹0.00')).not.toBeInTheDocument();
    expect(row.getByText('₹2,629.00')).toBeInTheDocument();
    expect(row.getByText('Overdue')).toBeInTheDocument();
    expect(row.getByText('ESY-MTR-10003')).toBeInTheDocument();
    expect(row.getByText('317.02 kWh')).toBeInTheDocument();
    expect(
      screen.getByText(/Legacy bill generated using the previous tariff system\. Detailed charge breakdown is unavailable\./)
    ).toBeInTheDocument();
  });

  it('shows the stored charge details of official bills', async () => {
    await renderBills();
    const row = within(rowFor('B-C002-2026-12'));

    expect(row.getByText('Official Tariff')).toBeInTheDocument();
    expect(row.getByText('₹1,166.00')).toBeInTheDocument();
    expect(row.getByText('₹50.00')).toBeInTheDocument();
    expect(row.getByText('₹60.80')).toBeInTheDocument();
    expect(row.getByText('₹0.00')).toBeInTheDocument();
    expect(row.getByText('₹1,276.80')).toBeInTheDocument();
    expect(row.queryByText('N/A')).not.toBeInTheDocument();
  });

  it('shows each bill exactly once', async () => {
    await renderBills();

    expect(screen.getAllByText('B-C002-2026-11')).toHaveLength(1);
    expect(screen.getAllByText('B-C002-2026-12')).toHaveLength(1);
  });

  it('keeps the existing server-side search and status filtering', async () => {
    await renderBills();
    expect(getUserBillsPage).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 'C002', status: 'All', search: '' }));

    const pendingButton = screen.getAllByRole('button').find((button) => button.textContent?.startsWith('Pending'));
    fireEvent.click(pendingButton as HTMLButtonElement);
    await waitFor(() =>
      expect(getUserBillsPage).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'Pending', page: 1 }))
    );

    fireEvent.change(screen.getByPlaceholderText('Search by Bill ID...'), { target: { value: ' 2026-11 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(getUserBillsPage).toHaveBeenLastCalledWith(expect.objectContaining({ search: '2026-11', status: 'Pending' }))
    );
  });
});
