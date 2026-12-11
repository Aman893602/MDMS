import test from 'node:test';
import assert from 'node:assert/strict';

import { amountMismatches, chargeFieldsFor, planChanges, verifyChanges } from '../../scripts/add-bill-charge-fields.mjs';

const legacy = (id, monthKey = '2026-11', extra = {}) => ({
  id, userId: 'C002', meterId: 'M0003', zoneId: 'Z001', month: 'November 2026', monthKey,
  amount: 2629, dueDate: '2026-12-10', status: 'Overdue', units: 317.02, tariffCategory: 'Domestic', generatedDate: '2026-11-01', ...extra,
});
const payments = [{ id: 'P1', userId: 'C002', billId: 'B1', meterId: 'M0003', amount: 2629, paidOn: '2026-12-05', method: 'UPI', status: 'Paid', transactionRef: 'T1' }];
const apply = (bills) => {
  const patches = new Map(planChanges(bills).map((c) => [c.id, c.patch]));
  return bills.map((bill) => ({ ...bill, ...(patches.get(bill.id) ?? {}) }));
};

test('legacy bills get explicit null breakdown values and keep their stored amount', () => {
  assert.deepEqual(chargeFieldsFor(legacy('B1')), { energyCharge: null, fixedCharge: null, tax: null, lateFee: null, tariffType: 'legacy' });
  const [updated] = apply([legacy('B1')]);
  assert.equal(updated.amount, 2629);
  assert.equal(updated.dueDate, '2026-12-10');
  assert.equal(updated.status, 'Overdue');
});

test('official bills get the shared calculateBill breakdown (256-unit example)', () => {
  const bill = legacy('B-C002-2026-12', '2026-12', { month: 'December 2026', units: 256, amount: 1276.8, dueDate: '2027-01-12', status: 'Pending' });
  assert.deepEqual(chargeFieldsFor(bill), { energyCharge: 1166, fixedCharge: 50, tax: 60.8, lateFee: 0, tariffType: 'official' });
  const [updated] = apply([bill]);
  assert.equal(updated.energyCharge + updated.fixedCharge + updated.tax + updated.lateFee, updated.amount);
  assert.deepEqual(amountMismatches([updated]), []);
  assert.deepEqual(amountMismatches([{ ...updated, amount: 999 }]), ['B-C002-2026-12'], 'mismatch is reported, never fixed');
});

test('existing equivalent fields are preserved and the script is idempotent', () => {
  const partial = legacy('B1', '2026-11', { tariffType: 'legacy', lateFee: 25 });
  assert.deepEqual(chargeFieldsFor(partial), { energyCharge: null, fixedCharge: null, tax: null });
  const once = apply([legacy('B1'), legacy('B2')]);
  assert.deepEqual(planChanges(once), [], 'second run changes nothing');
  assert.deepEqual(apply(once), once);
});

test('verification passes for an additive change and keeps payments identical', () => {
  const before = { bills: [legacy('B1'), legacy('B2')], payments };
  const after = { bills: apply(before.bills), payments: structuredClone(payments) };
  assert.deepEqual(verifyChanges(before, after), []);
});

test('verification catches changed amounts, statuses, due dates, payments and duplicates', () => {
  const before = { bills: [legacy('B1'), legacy('B2')], payments };
  const updated = apply(before.bills);

  const changed = (mutate) => verifyChanges(before, { bills: mutate(structuredClone(updated)), payments });
  assert.match(changed((b) => { b[0].amount = 1; return b; }).join(), /field amount changed/);
  assert.match(changed((b) => { b[0].status = 'Paid'; return b; }).join(), /field status changed/);
  assert.match(changed((b) => { b[0].dueDate = '2026-12-12'; return b; }).join(), /field dueDate changed/);
  assert.match(changed((b) => [...b, { ...b[0] }]).join(), /Bill count changed|Duplicate bill IDs/);
  assert.match(changed((b) => { b[0].extra = 1; return b; }).join(), /unexpected field extra/);
  assert.match(verifyChanges(before, { bills: updated, payments: [{ ...payments[0], status: 'Pending' }] }).join(), /Payment records changed/);
});
