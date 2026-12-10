import { describe, expect, it } from 'vitest';

import {
  OFFICIAL_TARIFF,
  calculateBill,
  dailyEnergyCosts,
  dueDateFor,
  isLateFeeApplicable,
  usesOfficialTariff,
} from './tariff';

describe('calculateBill - official Phase 3 tariff', () => {
  it.each([
    // units, energy, fixed, tax, total
    [0, 0, 50, 2.5, 52.5],
    [100, 350, 50, 20, 420],
    [101, 354.8, 50, 20.24, 425.04],
    [200, 830, 50, 44, 924],
    [201, 836, 50, 44.3, 930.3],
  ])('%d units', (units, energy, fixed, tax, total) => {
    const bill = calculateBill(units, OFFICIAL_TARIFF);

    expect(bill.energyCharge).toBe(energy);
    expect(bill.fixedCharge).toBe(fixed);
    expect(bill.tax).toBe(tax);
    expect(bill.lateFee).toBe(0);
    expect(bill.total).toBe(total);
  });

  it('matches the official worked example for 256 units', () => {
    const bill = calculateBill(256, OFFICIAL_TARIFF);

    expect(bill.slabs.map((slab) => [slab.units, slab.rate, slab.amount])).toEqual([
      [100, 3.5, 350],
      [100, 4.8, 480],
      [56, 6, 336],
    ]);
    expect(bill.energyCharge).toBe(1166);
    expect(bill.fixedCharge).toBe(50);
    expect(bill.tax).toBe(60.8);
    expect(bill.totalBeforeLateFee).toBe(1276.8);
    expect(bill.total).toBe(1276.8);

    const late = calculateBill(256, OFFICIAL_TARIFF, { lateFeeApplicable: true });
    expect(late.lateFee).toBe(25);
    expect(late.total).toBe(1301.8);
  });

  it('rounds the final total to two decimal places', () => {
    const bill = calculateBill(123.456);

    expect(bill.total).toBe(Math.round(bill.total * 100) / 100);
    expect(bill.total).toBe(
      Math.round((bill.energyCharge + bill.fixedCharge + bill.tax) * 100) / 100
    );
  });

  it('rejects negative or non-numeric units', () => {
    expect(() => calculateBill(-1)).toThrow(RangeError);
    expect(() => calculateBill(Number.NaN)).toThrow(RangeError);
  });
});

describe('due date and late fee', () => {
  it('is the 12th of the following month', () => {
    expect(dueDateFor('2026-12')).toBe('2027-01-12');
    expect(dueDateFor('2026-01')).toBe('2026-02-12');
  });

  it('applies the late fee only to unpaid bills after the due date', () => {
    const dueDate = '2027-01-12';

    expect(isLateFeeApplicable('Pending', dueDate, new Date(2027, 0, 12))).toBe(false);
    expect(isLateFeeApplicable('Pending', dueDate, new Date(2027, 0, 13))).toBe(true);
    expect(isLateFeeApplicable('Overdue', dueDate, new Date(2027, 0, 20))).toBe(true);
    expect(isLateFeeApplicable('Paid', dueDate, new Date(2027, 0, 20))).toBe(false);
  });

  it('applies the official tariff from December 2026 onward only', () => {
    expect(usesOfficialTariff('2026-11')).toBe(false);
    expect(usesOfficialTariff('2026-12')).toBe(true);
    expect(usesOfficialTariff('2027-01')).toBe(true);
    expect(usesOfficialTariff(undefined)).toBe(false);
  });
});

describe('dailyEnergyCosts', () => {
  it('reconciles exactly with the energy charge across slab boundaries', () => {
    const days = [40, 40, 40, 40, 40, 30.7, 25.3];
    const costs = dailyEnergyCosts(days);
    const total = days.reduce((sum, units) => sum + units, 0);

    expect(costs).toHaveLength(days.length);
    expect(Math.round(costs.reduce((sum, cost) => sum + cost, 0) * 100) / 100).toBe(
      calculateBill(total).energyCharge
    );
    // Day 3 crosses 100 units: 20 units at 3.50 + 20 units at 4.80
    expect(costs[2]).toBe(166);
  });

  it('returns no costs for no days', () => {
    expect(dailyEnergyCosts([])).toEqual([]);
  });
});
