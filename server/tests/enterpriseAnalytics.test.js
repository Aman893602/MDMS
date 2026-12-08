import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregateReadings, periodRange, userStatistics } from '../services/enterpriseAnalytics.js';
import { preparePhase2 } from '../../scripts/prepare-phase2-data.mjs';

const zones = [{ id: 'Z1', name: 'North' }, { id: 'Z2', name: 'South' }];
const meters = [{ id: 'M1', zoneId: 'Z1' }, { id: 'M2', zoneId: 'Z2' }];
test('calendar ranges handle leap years and a week crossing the year boundary', () => {
  assert.deepEqual(periodRange('month', '2024-02-15'), { from: '2024-02-01', to: '2024-02-29' });
  assert.deepEqual(periodRange('week', '2027-01-01'), { from: '2026-12-28', to: '2027-01-03' });
  assert.throws(() => periodRange('day', '2026-02-30'));
});
test('all chart periods sum hourly units, not cumulative meter readings', () => {
  const readings = [
    { meterId: 'M1', date: '2026-12-07', hour: '18:00', units: 1.25, reading: 50000 },
    { meterId: 'M1', date: '2026-12-07', hour: '19:00', units: 2.75, reading: 50002.75 },
    { meterId: 'M2', date: '2026-12-07', hour: '18:00', units: 3 },
    { meterId: 'missing', date: '2026-12-07', hour: '18:00', units: 999 },
    { meterId: 'M1', date: '2025-12-07', hour: '18:00', units: 999 },
  ];
  for (const [period, length] of [['day', 24], ['week', 7], ['month', 5], ['year', 12]]) {
    const report = aggregateReadings(readings, meters, zones, period, '2026-12-07');
    assert.equal(report.rows.length, length);
    assert.deepEqual(report.totals.map(t => t.units), [4, 3]);
    assert.equal(report.readingCount, 3);
  }
});
test('month days 29 to 31 form week five; empty periods are zero-filled', () => {
  const report = aggregateReadings([{ meterId: 'M1', date: '2026-12-31', hour: '23:00', units: 5 }], meters, zones, 'month', '2026-12-07');
  assert.equal(report.rows[4].Z1, 5);
  assert.equal(report.rows[0].Z1, 0);
  assert.equal(aggregateReadings([], meters, zones, 'year', '2026-12-07').totals[0].units, 0);
});
test('yearly user counts respect creation, deactivation and reactivation history', () => {
  const users = [
    { createdAt: '2025-01-01T00:00:00.000Z', status: 'Active', statusHistory: [{ at: '2025-01-01', status: 'Active' }, { at: '2025-11-01', status: 'Inactive' }, { at: '2026-01-01', status: 'Active' }] },
    { createdAt: '2026-02-01T00:00:00.000Z', deactivatedAt: '2026-03-01T00:00:00.000Z', status: 'Inactive' },
  ];
  const stats = userStatistics(users, new Date('2026-12-07T12:00:00Z'));
  assert.deepEqual(stats.map(s => [s.active, s.inactive]), [[0, 1], [1, 1]]);
});
test('seed adds missing data idempotently and preserves existing records and passwords', () => {
  const db = { users: [{ id: 'U1', role: 'EnterpriseAdmin', status: 'Active', password: 'keep-existing', createdAt: '2024-02-01T00:00:00.000Z' }], zones: [{ id: 'Z001', latitude: 10, longitude: 20, status: 'Active' }], meters: [{ id: 'M1', zoneId: 'Z001', userId: 'U1', lastReading: 10 }], hourlyReadings: [{ id: 'existing', meterId: 'M1', date: '2026-12-07', hour: '00:00', units: 99 }], notifications: [] };
  preparePhase2(db, '2026-12-07');
  const first = structuredClone(db);
  const summary = preparePhase2(db, '2026-12-07');
  assert.deepEqual(db, first);
  assert.equal(summary.readingsAdded, 0);
  assert.equal(db.users[0].password, 'keep-existing');
  assert.equal(db.zones[0].latitude, 10);
  assert.equal(db.hourlyReadings[0].units, 99);
});
