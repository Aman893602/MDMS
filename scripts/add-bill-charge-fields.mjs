// Adds charge-breakdown fields to existing bills (npm run prepare:bill-charges).
//
// - Legacy bills (billing month before OFFICIAL_TARIFF_EFFECTIVE_MONTH) were
//   issued with the previous tariff. Their breakdown is unknown, so they get
//   explicit nulls and tariffType "legacy". Their stored amounts are untouched.
// - Official bills get energyCharge, fixedCharge, tax and lateFee from the
//   shared calculateBill() (src/shared/billing/tariff.ts). Existing amounts
//   are never changed; a mismatch is only reported.
// - Only missing fields are added: existing values are preserved, and running
//   the script again changes nothing. No bill is created or deleted, and
//   payments are never written.
//
// When JSON Server is running the changes go through its API (it keeps the
// database in memory, so editing db.json directly would be overwritten).
// Otherwise db.json is edited directly. A timestamped backup of db.json is
// always written first.

import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { calculateBill, usesOfficialTariff } from '../src/shared/billing/tariff.ts';

export const CHARGE_FIELDS = ['energyCharge', 'fixedCharge', 'tax', 'lateFee', 'tariffType'];

const LEGACY_FIELDS = { energyCharge: null, fixedCharge: null, tax: null, lateFee: null, tariffType: 'legacy' };

const isOfficialBill = (bill) => (bill.tariffType ? bill.tariffType === 'official' : usesOfficialTariff(bill.monthKey));

/** Fields to add to one bill. Fields the bill already has are never replaced. */
export function chargeFieldsFor(bill) {
  let fields;
  if (isOfficialBill(bill)) {
    const calculation = calculateBill(Number(bill.units));
    fields = {
      energyCharge: calculation.energyCharge,
      fixedCharge: calculation.fixedCharge,
      tax: calculation.tax,
      lateFee: 0, // stored at issue time; the late fee is applied after the due date
      tariffType: 'official',
    };
  } else {
    fields = LEGACY_FIELDS;
  }
  return Object.fromEntries(Object.entries(fields).filter(([key]) => !(key in bill)));
}

/** One PATCH per bill that is missing at least one field. */
export function planChanges(bills) {
  return bills
    .map((bill) => ({ id: bill.id, patch: chargeFieldsFor(bill) }))
    .filter((change) => Object.keys(change.patch).length > 0);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Compares bills and payments before and after. Returns a list of problems. */
export function verifyChanges(before, after) {
  const problems = [];
  if (after.bills.length !== before.bills.length) problems.push(`Bill count changed: ${before.bills.length} -> ${after.bills.length}`);
  if (new Set(after.bills.map((bill) => bill.id)).size !== after.bills.length) problems.push('Duplicate bill IDs found.');

  const afterById = new Map(after.bills.map((bill) => [bill.id, bill]));
  for (const original of before.bills) {
    const updated = afterById.get(original.id);
    if (!updated) {
      problems.push(`Bill ${original.id} is missing.`);
      continue;
    }
    // Every original field keeps its exact value
    for (const [key, value] of Object.entries(original)) {
      if (!same(updated[key], value)) problems.push(`Bill ${original.id}: field ${key} changed.`);
    }
    // Only the approved fields are added
    for (const key of Object.keys(updated)) {
      if (!(key in original) && !CHARGE_FIELDS.includes(key)) problems.push(`Bill ${original.id}: unexpected field ${key}.`);
    }
    // Classification
    if (isOfficialBill(updated)) {
      if (updated.tariffType !== 'official' || [updated.energyCharge, updated.fixedCharge, updated.tax, updated.lateFee].some((v) => typeof v !== 'number')) {
        problems.push(`Bill ${original.id}: official bill without a complete breakdown.`);
      }
    } else if (CHARGE_FIELDS.slice(0, 4).some((key) => updated[key] !== null && !(key in original)) || updated.tariffType !== 'legacy') {
      problems.push(`Bill ${original.id}: legacy bill is not marked legacy with null breakdown.`);
    }
  }
  for (const bill of after.bills) {
    if (!before.bills.some((original) => original.id === bill.id)) problems.push(`Unexpected new bill ${bill.id}.`);
  }
  if (!same(before.payments, after.payments)) problems.push('Payment records changed.');
  return problems;
}

/** Official bills whose stored amount differs from the calculated total (reported, never changed). */
export function amountMismatches(bills) {
  return bills
    .filter((bill) => bill.tariffType === 'official')
    .filter((bill) => Math.abs(Number(bill.amount) - calculateBill(Number(bill.units)).totalBeforeLateFee) > 0.005)
    .map((bill) => bill.id);
}

const timestamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

async function main() {
  const databasePath = fileURLToPath(new URL('../db.json', import.meta.url));
  const dbUrl = process.env.DB_URL || 'http://localhost:3000';
  const dryRun = process.argv.includes('--dry-run');

  const getJson = async (path) => {
    const response = await fetch(`${dbUrl}${path}`);
    if (!response.ok) throw new Error(`GET ${path} failed with ${response.status}`);
    return response.json();
  };

  let mode = 'api';
  let before;
  try {
    before = { bills: await getJson('/bills'), payments: await getJson('/payments') };
  } catch {
    mode = 'file';
    const db = JSON.parse(await readFile(databasePath, 'utf8'));
    before = { bills: db.bills, payments: db.payments };
  }

  const changes = planChanges(before.bills);
  console.log(`Mode: ${mode === 'api' ? `JSON Server API (${dbUrl})` : 'db.json file (JSON Server not running)'}`);
  console.log(`Bills: ${before.bills.length}; bills needing fields: ${changes.length}; payments: ${before.payments.length}`);
  const legacyCount = changes.filter((change) => change.patch.tariffType === 'legacy').length;
  console.log(`To add: ${legacyCount} legacy, ${changes.length - legacyCount} official`);

  if (dryRun || changes.length === 0) {
    console.log(dryRun ? 'Dry run: nothing written.' : 'Nothing to do: every bill already has the charge fields.');
    return;
  }

  const backupPath = resolve(databasePath, '..', `db-before-bill-charges-backup-${timestamp()}.json`);
  await copyFile(databasePath, backupPath);
  console.log(`Backup written: ${backupPath}`);

  if (mode === 'api') {
    let done = 0;
    for (const change of changes) {
      const response = await fetch(`${dbUrl}/bills/${encodeURIComponent(change.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(change.patch),
      });
      if (!response.ok) throw new Error(`PATCH /bills/${change.id} failed with ${response.status} after ${done} bills`);
      done++;
      if (done % 100 === 0) console.log(`  ${done}/${changes.length} bills updated`);
    }
  } else {
    const db = JSON.parse(await readFile(databasePath, 'utf8'));
    const patches = new Map(changes.map((change) => [change.id, change.patch]));
    db.bills = db.bills.map((bill) => (patches.has(bill.id) ? { ...bill, ...patches.get(bill.id) } : bill));
    await writeFile(databasePath, JSON.stringify(db, null, 2));
  }

  const after =
    mode === 'api'
      ? { bills: await getJson('/bills'), payments: await getJson('/payments') }
      : (({ bills, payments }) => ({ bills, payments }))(JSON.parse(await readFile(databasePath, 'utf8')));

  const problems = verifyChanges(before, after);
  if (problems.length) {
    console.error(`Verification FAILED (${problems.length} problems):\n  ${problems.slice(0, 20).join('\n  ')}`);
    console.error(`Restore from ${backupPath} if needed.`);
    process.exitCode = 1;
    return;
  }
  console.log(`Verified: ${after.bills.length} bills, all original fields unchanged; ${after.payments.length} payments unchanged.`);
  const mismatches = amountMismatches(after.bills);
  if (mismatches.length) console.log(`Note: official bills whose stored amount differs from calculateBill (not changed): ${mismatches.join(', ')}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
