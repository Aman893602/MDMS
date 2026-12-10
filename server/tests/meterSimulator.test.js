import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HOURLY_PROFILE, applyTick, billIdFor, buildCheckpoint, createState, initMeterState, isEligible,
  liveSnapshotForUser, localDateKey, persistCheckpoint, pruneState, resolveBaseline, syncEligibility,
} from '../services/meterSimulator.js';

const at = (iso) => new Date(iso).getTime(); // local time (no Z), matching the simulator
const rngConst = (value) => () => value; // 0.5 => no noise, no spike

const users = [
  { id: 'C1', role: 'Customer', status: 'Active' },
  { id: 'C2', role: 'Customer', status: 'Active' },
  { id: 'C3', role: 'Customer', status: 'Inactive' },
  { id: 'ZA1', role: 'ZoneAdmin', status: 'Active' },
];
const meters = [
  { id: 'M1', userId: 'C1', status: 'Active', tariffCategory: 'Domestic', lastReading: 90 },
  { id: 'M2', userId: 'C1', status: 'Active', tariffCategory: 'Domestic', lastReading: 500 },
  { id: 'M3', userId: 'C2', status: 'Active', tariffCategory: 'Commercial', lastReading: 1000 },
  { id: 'M4', userId: 'C2', status: 'Maintenance', tariffCategory: 'Commercial', lastReading: 10 },
  { id: 'M5', userId: 'C3', status: 'Active', tariffCategory: 'Domestic', lastReading: 10 },
];
const dailyRows = [
  { id: 'D1', meterId: 'M1', userId: 'C1', date: '2026-11-25', reading: 98, units: 8, cost: 64 },
  { id: 'D2', meterId: 'M1', userId: 'C1', date: '2026-11-26', reading: 110, units: 12, cost: 96 },
  { id: 'D3', meterId: 'M3', userId: 'C2', date: '2026-11-26', reading: 1200, units: 24, cost: 240 },
];

function buildState(now) {
  const state = createState();
  const { toInitialise } = syncEligibility(state, meters, users, now);
  for (const meter of toInitialise) initMeterState(state, meter, { dailyRows, now });
  return state;
}

function fakeDb() {
  const tables = { hourlyReadings: [], dailyData: [], meters: meters.map((m) => ({ ...m })) };
  let seq = 0;
  const calls = { create: 0, patch: 0 };
  return {
    tables, calls,
    async list(collection, params = {}) {
      return tables[collection].filter((row) => Object.entries(params).every(([k, v]) => String(row[k]) === String(v)));
    },
    async create(collection, body) {
      calls.create++;
      const row = { ...body, id: `rand-${++seq}` }; // JSON Server ignores client ids
      tables[collection].push(row);
      return row;
    },
    async patch(collection, id, body) {
      calls.patch++;
      const row = tables[collection].find((item) => item.id === id);
      if (!row) throw new Error('404');
      Object.assign(row, body);
      return row;
    },
  };
}

test('hourly profile is normalized', () => {
  assert.ok(Math.abs(HOURLY_PROFILE.reduce((a, b) => a + b, 0) - 1) < 1e-9);
});

test('baseline uses the latest cumulative dailyData reading, else meters.lastReading, never hourly fixtures', () => {
  assert.deepEqual(resolveBaseline(meters[0], dailyRows), { register: 110, source: 'dailyData', date: '2026-11-26' });
  assert.equal(resolveBaseline(meters[1], dailyRows).register, 500);
  assert.equal(resolveBaseline(meters[1], dailyRows).source, 'meters.lastReading');
  // A stale, lower meters.lastReading (90) does not override the dailyData chain (110).
  assert.equal(resolveBaseline({ ...meters[0], lastReading: 90 }, dailyRows).register, 110);
});

test('only active meters of active customers are eligible', () => {
  const byId = new Map(users.map((u) => [u.id, u]));
  assert.deepEqual(meters.filter((m) => isEligible(m, byId)).map((m) => m.id), ['M1', 'M2', 'M3']);
  const state = buildState(at('2026-12-10T10:00:00'));
  assert.deepEqual([...state.meters.keys()].sort(), ['M1', 'M2', 'M3']);
});

test('every eligible meter advances, registers only increase, and readings carry the right userId', () => {
  let now = at('2026-12-10T10:00:00');
  const state = buildState(now);
  const before = new Map([...state.meters].map(([id, m]) => [id, m.register]));
  for (let i = 0; i < 20; i++) {
    const previous = new Map([...state.meters].map(([id, m]) => [id, m.register]));
    now += 15_000;
    applyTick(state, now, Math.random);
    for (const [id, m] of state.meters) assert.ok(m.register > previous.get(id), `${id} must increase`);
  }
  for (const [id, m] of state.meters) assert.ok(m.register > before.get(id));
  for (const op of buildCheckpoint(state).filter((o) => o.kind !== 'meter')) {
    assert.equal(op.body.userId, meters.find((m) => m.id === op.body.meterId).userId);
  }
});

test('consumption is split across hour and midnight boundaries and stays consistent', () => {
  const start = at('2026-12-31T23:59:50');
  const state = buildState(start);
  applyTick(state, at('2027-01-01T00:00:10'), rngConst(0.5));
  const m1 = state.meters.get('M1');
  assert.deepEqual([...m1.days.keys()], ['2026-12-31', '2027-01-01']);
  assert.deepEqual([...m1.hours.keys()], ['2026-12-31|23:00', '2027-01-01|00:00']);
  const dec = m1.days.get('2026-12-31');
  const jan = m1.days.get('2027-01-01');
  // Day register chain: previous register + units == register at end of day.
  assert.ok(Math.abs(110 + dec.units - dec.reading) < 1e-9);
  assert.ok(Math.abs(dec.reading + jan.units - jan.reading) < 1e-9);
  assert.equal(jan.reading, m1.register);
  // 10 s at hour 23 and 10 s at hour 0, with no noise.
  const expected = (h) => m1.avgDailyKwh * HOURLY_PROFILE[h] * (10 / 3600);
  assert.ok(Math.abs(dec.units - expected(23)) < 1e-12);
  assert.ok(Math.abs(jan.units - expected(0)) < 1e-12);
});

test('December rows reference the December bill id but never create bills or billDays', async () => {
  const now = at('2026-12-10T10:00:00');
  const state = buildState(now);
  applyTick(state, now + 20_000, rngConst(0.5));
  const ops = buildCheckpoint(state);
  assert.ok(ops.every((op) => ['hourly', 'daily', 'meter'].includes(op.kind)));
  const daily = ops.filter((op) => op.kind === 'daily');
  assert.ok(daily.every((op) => op.body.billId === billIdFor(op.body.userId, '2026-12-10')));
  assert.equal(billIdFor('C1', '2026-12-10'), 'B-C1-2026-12');
  const db = fakeDb();
  await persistCheckpoint(db, state, ops);
  assert.equal(db.tables.bills, undefined);
  assert.equal(db.tables.billDays, undefined);
});

test('checkpoints upsert by natural key: no duplicates across checkpoints or restarts', async () => {
  let now = at('2026-12-10T10:00:00');
  const db = fakeDb();
  let state = buildState(now);
  for (let round = 0; round < 3; round++) {
    now += 20_000;
    applyTick(state, now, Math.random);
    const result = await persistCheckpoint(db, state, buildCheckpoint(state));
    assert.equal(result.failed, 0);
  }
  assert.equal(buildCheckpoint(state).length, 0, 'nothing is dirty after a successful checkpoint');
  const keyCount = (rows, keyOf) => new Set(rows.map(keyOf)).size;
  assert.equal(db.tables.hourlyReadings.length, 3); // 3 meters x 1 hour
  assert.equal(db.tables.dailyData.length, 3); // 3 meters x 1 day
  assert.equal(keyCount(db.tables.hourlyReadings, (r) => `${r.meterId}${r.date}${r.hour}`), 3);

  // Restart: a fresh state (empty id map) must PATCH the same rows, not POST new ones.
  const savedM1 = { ...db.tables.dailyData.find((r) => r.meterId === 'M1') };
  state = createState();
  const { toInitialise } = syncEligibility(state, meters, users, now);
  for (const meter of toInitialise) {
    initMeterState(state, meter, { dailyRows: [...dailyRows, ...db.tables.dailyData], todayHourlyRows: [], now });
  }
  assert.equal(state.meters.get('M1').register, savedM1.reading, 'restart resumes from the saved register');
  now += 100_000; // long enough to move the 2-decimal daily reading
  applyTick(state, now, rngConst(0.5));
  await persistCheckpoint(db, state, buildCheckpoint(state));
  assert.equal(db.tables.hourlyReadings.length, 3);
  assert.equal(db.tables.dailyData.length, 3);
  assert.ok(db.tables.dailyData.find((r) => r.meterId === 'M1').reading > savedM1.reading);
});

test('failed writes stay dirty and are retried at the next checkpoint', async () => {
  const now = at('2026-12-10T10:00:00');
  const state = buildState(now);
  applyTick(state, now + 20_000, rngConst(0.5));
  const db = fakeDb();
  const failing = { ...db, create: async () => { throw new Error('JSON Server down'); }, patch: async () => { throw new Error('JSON Server down'); } };
  const failed = await persistCheckpoint(failing, state, buildCheckpoint(state));
  assert.equal(failed.written, 0);
  assert.ok(buildCheckpoint(state).length > 0);
  const retried = await persistCheckpoint(db, state, buildCheckpoint(state));
  assert.equal(retried.failed, 0);
  assert.equal(buildCheckpoint(state).length, 0);
});

test('inactive meters stop generating and reactivated meters resume without back-fill', () => {
  let now = at('2026-12-10T10:00:00');
  const state = buildState(now);
  const statusChanged = meters.map((m) => (m.id === 'M3' ? { ...m, status: 'Maintenance' } : m));
  syncEligibility(state, statusChanged, users, now);
  const frozen = state.meters.get('M3').register;
  now += 60 * 60 * 1000;
  applyTick(state, now, rngConst(0.5));
  assert.equal(state.meters.get('M3').register, frozen);
  syncEligibility(state, meters, users, now);
  now += 10_000;
  applyTick(state, now, rngConst(0.5));
  const resumed = state.meters.get('M3').register - frozen;
  assert.ok(resumed > 0 && resumed < 0.1, 'only the 10 s since reactivation is metered');
});

test('long pauses are capped so readings are not invented', () => {
  const now = at('2026-12-10T10:00:00');
  const state = buildState(now);
  const summary = applyTick(state, now + 6 * 60 * 60 * 1000, rngConst(0.5));
  assert.equal(summary.capped, 3);
  const m1 = state.meters.get('M1');
  assert.ok(m1.register - 110 < m1.avgDailyKwh * 0.01);
});

test('live snapshot contains only the requested customer meters, aggregated per meter', () => {
  const now = at('2026-12-10T10:00:00');
  const state = buildState(now);
  applyTick(state, now + 20_000, rngConst(0.5));
  const c1 = liveSnapshotForUser(state, 'C1', now + 20_000);
  assert.deepEqual(c1.meters.map((m) => m.meterId).sort(), ['M1', 'M2']);
  assert.ok(c1.meters.every((m) => m.today.date === localDateKey(now) && m.hours.length === 1));
  const c2 = liveSnapshotForUser(state, 'C2', now + 20_000);
  assert.deepEqual(c2.meters.map((m) => m.meterId), ['M3']);
  assert.equal(liveSnapshotForUser(state, 'C3', now).meters.length, 0);
  assert.equal(liveSnapshotForUser(state, 'C99', now).meters.length, 0);
});

test('saved buckets from earlier days are pruned', async () => {
  let now = at('2026-12-10T23:59:00');
  const state = buildState(now);
  now = at('2026-12-11T00:00:30');
  applyTick(state, now, rngConst(0.5));
  await persistCheckpoint(fakeDb(), state, buildCheckpoint(state));
  pruneState(state, at('2026-12-12T09:00:00'));
  const m1 = state.meters.get('M1');
  assert.equal(m1.hours.size, 0);
  assert.deepEqual([...m1.days.keys()], ['2026-12-11']);
});
