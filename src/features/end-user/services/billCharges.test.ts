import { describe, expect, it } from 'vitest';

import { formatCharge, getBillCharges, getTariffType } from './billCharges';
import type { Bill } from './billService';

// A legacy bill exactly as stored in db.json after npm run prepare:bill-charges
const legacyBill: Bill = {
  id: 'B-C002-2026-11',
  userId: 'C002',
  meterId: 'M0003',
  month: 'November 2026',
  monthKey: '2026-11',
  amount: 2629,
  units: 317.02,
  dueDate: '2026-12-10',
  status: 'Overdue',
  tariffType: 'legacy',
  energyCharge: null,
  fixedCharge: null,
  tax: null,
  lateFee: null,
};

const officialBill: Bill = {
  ...legacyBill,
  id: 'B-C002-2026-12',
  month: 'December 2026',
  monthKey: '2026-12',
  units: 256,
  amount: 1276.8,
  dueDate: '2027-01-12',
  status: 'Pending',
  tariffType: 'official',
  energyCharge: 1166,
  fixedCharge: 50,
  tax: 60.8,
  lateFee: 0,
};

describe('getBillCharges - legacy bills', () => {
  it('keeps null breakdown values and the unchanged stored total', () => {
    const charges = getBillCharges(legacyBill, new Date(2026, 11, 20));

    expect(charges).toEqual({
      tariff: 'legacy',
      units: 317.02,
      energyCharge: null,
      fixedCharge: null,
      tax: null,
      lateFee: null,
      total: 2629,
    });
  });

  it('classifies bills without tariffType by billing month', () => {
    const { tariffType: _tariffType, ...withoutType } = legacyBill;
    void _tariffType;

    expect(getTariffType(withoutType)).toBe('legacy');
    expect(getTariffType({ ...withoutType, monthKey: '2026-12' })).toBe('official');
    expect(getTariffType(legacyBill)).toBe('legacy');
    expect(getTariffType(officialBill)).toBe('official');
  });
});

describe('getBillCharges - official bills', () => {
  it('displays the stored charge details (official 256-unit example)', () => {
    expect(getBillCharges(officialBill, new Date(2027, 0, 5))).toEqual({
      tariff: 'official',
      units: 256,
      energyCharge: 1166,
      fixedCharge: 50,
      tax: 60.8,
      lateFee: 0,
      total: 1276.8,
    });
  });

  it('uses stored values rather than recalculating them', () => {
    const stored = { ...officialBill, energyCharge: 1000, tax: 52.5, amount: 1102.5 };

    expect(getBillCharges(stored, new Date(2027, 0, 5)).total).toBe(1102.5);
  });

  it('breakdown always adds up to the total, including the late fee after the due date', () => {
    for (const today of [new Date(2027, 0, 5), new Date(2027, 0, 13)]) {
      const charges = getBillCharges(officialBill, today);
      const sum = (charges.energyCharge ?? 0) + (charges.fixedCharge ?? 0) + (charges.tax ?? 0) + (charges.lateFee ?? 0);

      expect(Math.round(sum * 100) / 100).toBe(charges.total);
    }

    expect(getBillCharges(officialBill, new Date(2027, 0, 13))).toMatchObject({ lateFee: 25, total: 1301.8 });
    expect(getBillCharges({ ...officialBill, status: 'Paid' }, new Date(2027, 0, 13)).lateFee).toBe(0);
  });

  it('falls back to the shared calculateBill when an official bill has no stored breakdown', () => {
    const { energyCharge: _e, fixedCharge: _f, tax: _t, lateFee: _l, ...noBreakdown } = officialBill;
    void [_e, _f, _t, _l];

    expect(getBillCharges(noBreakdown, new Date(2027, 0, 5))).toMatchObject({ energyCharge: 1166, tax: 60.8, total: 1276.8 });
  });
});

describe('formatCharge', () => {
  it('shows unavailable values as N/A, not ₹0', () => {
    expect(formatCharge(null)).toBe('N/A');
    expect(formatCharge(0)).toBe('₹0.00');
    expect(formatCharge(1166)).toBe('₹1,166.00');
  });
});
