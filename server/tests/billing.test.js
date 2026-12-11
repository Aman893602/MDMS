import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateBill, dailyCharges, money, monthRange } from '../../shared/billing.js';

for (const [units, energy, total] of [[0, 0, 52.5], [100, 350, 420], [101, 354.8, 425.04], [200, 830, 924], [201, 836, 930.3], [256, 1166, 1276.8]]) {
  test(`official progressive tariff: ${units} units`, () => {
    assert.equal(calculateBill(units).energyCharge, energy);
    assert.equal(calculateBill(units).total, total);
  });
}
test('invalid consumption is rejected, including non-finite values', () => {
  for (const units of [-1, NaN, Infinity, '100', undefined]) assert.throws(() => calculateBill(units));
});
test('daily amounts sum exactly to the monthly bill across slab boundaries', () => {
  const { breakdown, rows } = dailyCharges([{ date: '2026-11-01', units: 100.123 }, { date: '2026-11-02', units: 100.234 }, { date: '2026-11-30', units: 55.643 }], '2026-11');
  assert.equal(rows.length, 30); assert.equal(breakdown.total, 1276.8);
  assert.equal(money(rows.reduce((s, r) => s + r.cost, 0)), breakdown.total);
  assert.ok(rows.every(r => r.cost >= 0));
  assert.equal(rows.reduce((s, r) => s + r.units, 0), 256);
});
test('zero readings allocate fixed charge and tax; out-of-month readings are excluded', () => {
  const { rows, breakdown } = dailyCharges([{ date: '2026-03-01', units: 999 }], '2026-02');
  assert.equal(rows.length, 28); assert.equal(breakdown.total, 52.5);
  assert.equal(money(rows.reduce((s, r) => s + r.cost, 0)), 52.5);
  assert.throws(() => dailyCharges([{ date: '2026-02-01', units: -10 }], '2026-02'));
});
test('billing calendar handles leap years and December due dates', () => {
  assert.deepEqual(monthRange('2024-02'), { from: '2024-02-01', to: '2024-02-29', dueDate: '2024-03-12' });
  assert.equal(monthRange('2026-12').dueDate, '2027-01-12');
  for (const month of ['2026-13', '', '2026-1', '1999-12']) assert.throws(() => monthRange(month));
});
