import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getBillDetails } = vi.hoisted(() => ({ getBillDetails: vi.fn() }));

vi.mock('../services/billDetailsService', () => ({ getBillDetails }));
vi.mock('../../auth/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'C002', name: 'Customer Two', role: 'user' } }),
}));

import BillDetails from './BillDetails';
import type { Bill } from '../services/billService';

const meter = { id: 'M0003', meterNumber: 'ESY-MTR-10003', userId: 'C002', status: 'Active', tariffCategory: 'Domestic' };

const days = (billId: string, units: number[], start = 1000) => {
  let reading = start;
  return units.map((dayUnits, index) => {
    reading += dayUnits;
    return { id: `${billId}-${index}`, billId, userId: 'C002', meterId: 'M0003', date: `2026-12-${String(index + 1).padStart(2, '0')}`, reading, units: dayUnits, cost: 7 };
  });
};

const renderDetails = async (bill: Bill, unitsPerDay: number[]) => {
  getBillDetails.mockResolvedValueOnce({ bill, meter, readings: days(bill.id, unitsPerDay) });
  render(
    <MemoryRouter initialEntries={[`/user/bills/${bill.id}`]}>
      <Routes>
        <Route path="/user/bills/:billId" element={<BillDetails />} />
      </Routes>
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.getByText('Bill Details')).toBeInTheDocument());
};

const chargeValue = (label: string) =>
  (screen.getByText(label).parentElement as HTMLElement).querySelector('strong')?.textContent;

beforeEach(() => {
  getBillDetails.mockReset();
});

describe('Bill Details - tariff type', () => {
  it('identifies legacy bills, shows N/A breakdown and the stored total without fabricated charges', async () => {
    const legacy: Bill = {
      id: 'B-C002-2026-11', userId: 'C002', meterId: 'M0003', month: 'November 2026', monthKey: '2026-11',
      amount: 2629, units: 30, dueDate: '2026-12-10', status: 'Overdue',
      tariffType: 'legacy', energyCharge: null, fixedCharge: null, tax: null, lateFee: null,
    };
    await renderDetails(legacy, [10, 20]);

    expect(screen.getByText('Legacy Tariff')).toBeInTheDocument();
    expect(screen.getByText('Legacy tariff')).toBeInTheDocument();
    expect(screen.getByText(/Detailed charge breakdown is unavailable/)).toBeInTheDocument();
    for (const label of ['Energy Charge', 'Fixed Charge', 'Electricity Tax (5%)', 'Late Fee']) {
      expect(chargeValue(label)).toBe('N/A');
    }
    expect(chargeValue('Total Amount')).toBe('₹2,629.00');
    expect(screen.getByText('Daily Consumption Details')).toBeInTheDocument();
    expect(getBillDetails).toHaveBeenCalledWith('B-C002-2026-11', 'C002');
  });

  it('shows the stored official breakdown and daily costs that add up to the total', async () => {
    const official: Bill = {
      id: 'B-C002-2026-12', userId: 'C002', meterId: 'M0003', month: 'December 2026', monthKey: '2026-12',
      amount: 1276.8, units: 256, dueDate: '2099-01-12', status: 'Pending',
      tariffType: 'official', energyCharge: 1166, fixedCharge: 50, tax: 60.8, lateFee: 0,
    };
    await renderDetails(official, [60, 60, 60, 76]);

    expect(screen.getByText('Official Tariff')).toBeInTheDocument();
    expect(screen.getByText('Official Phase 3 tariff')).toBeInTheDocument();
    expect(chargeValue('Energy Charge')).toBe('₹1,166.00');
    expect(chargeValue('Fixed Charge')).toBe('₹50.00');
    expect(chargeValue('Electricity Tax (5%)')).toBe('₹60.80');
    expect(chargeValue('Late Fee')).toBe('₹0.00');
    expect(chargeValue('Total Amount')).toBe('₹1,276.80');
    expect(screen.queryByText(/Detailed charge breakdown is unavailable/)).not.toBeInTheDocument();

    // Daily energy costs + fixed + tax + late fee reconcile with the total
    const table = screen.getByRole('table');
    const body = table.querySelector('tbody') as HTMLElement;
    const parse = (text: string | null | undefined) => Number(String(text).replace(/[₹,]/g, ''));
    const dailyCosts = within(body).getAllByRole('row').map((row) => parse(row.lastElementChild?.textContent));
    expect(dailyCosts).toHaveLength(4);
    const dailySum = Math.round(dailyCosts.reduce((sum, cost) => sum + cost, 0) * 100) / 100;
    expect(dailySum).toBe(1166);
    expect(Math.round((dailySum + 50 + 60.8 + 0) * 100) / 100).toBe(1276.8);

    const footer = table.querySelector('tfoot') as HTMLElement;
    expect(within(footer).getByText('₹1,276.80')).toBeInTheDocument();
  });

  it('keeps the print/download action and the payment button', async () => {
    const legacy: Bill = {
      id: 'B1', userId: 'C002', meterId: 'M0003', month: 'November 2026', monthKey: '2026-11',
      amount: 100, units: 10, dueDate: '2026-12-10', status: 'Pending', tariffType: 'legacy',
      energyCharge: null, fixedCharge: null, tax: null, lateFee: null,
    };
    await renderDetails(legacy, [10]);

    expect(screen.getByRole('button', { name: /Download PDF/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay Now' })).toBeInTheDocument();
  });
});
