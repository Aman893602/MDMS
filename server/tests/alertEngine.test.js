import test from "node:test";
import assert from "node:assert/strict";

import {
  ALERT_RULES,
  addDays,
  buildAlertNotification,
  buildAlertRecord,
  evaluateAlerts,
  monitoredMeters,
  planDueReminders,
  planNewAlerts,
  runAutomaticChecks,
  zoneThresholds,
} from "../services/alertEngine.js";

const TODAY = "2026-12-10";
const settings = [{ id: "ZS-Z001", scope: "Zone", zoneId: "Z001", highConsumption: 20, lowConsumption: 10, abnormalFrequency: 8, inactiveDuration: 30 }];
const meter = (id, userId, extra = {}) => ({ id, userId, customerId: userId, zoneId: "Z001", status: "Active", ...extra });
const days = (meterId, from, count, units = 12) =>
  Array.from({ length: count }, (_, index) => ({ meterId, date: addDays(from, index), units, reading: 1000 + index }));
const fullDay = (meterId, date) =>
  Array.from({ length: 24 }, (_, hour) => ({ meterId, date, hour: `${String(hour).padStart(2, "0")}:00` }));

test("zone thresholds use the Zone Admin mapping and defaults", () => {
  assert.deepEqual(zoneThresholds({ alertThresholdKwh: 20, highConsumptionMultiplier: 1.5 }), {
    highConsumption: 20, lowConsumption: 10, abnormalFrequency: 8, inactiveDuration: 30,
  });
  assert.deepEqual(zoneThresholds(undefined), { highConsumption: 500, lowConsumption: 10, abnormalFrequency: 5, inactiveDuration: 30 });
});

test("only active meters of active customers are monitored", () => {
  const users = [{ id: "C1", role: "Customer", status: "Active" }, { id: "C2", role: "Customer", status: "Inactive" }];
  const meters = [meter("M1", "C1"), meter("M2", "C2"), meter("M3", "C1", { status: "Maintenance" })];
  assert.deepEqual(monitoredMeters(meters, users).map((m) => m.id), ["M1"]);
});

test("high consumption uses the zone threshold and is linked to meter, customer and zone", () => {
  const dailyRows = [...days("M1", "2026-12-03", 8), { meterId: "M1", date: TODAY, units: 26.4 }];
  const [alert] = evaluateAlerts({ meters: [meter("M1", "C1")], dailyRows, settings, today: TODAY });
  assert.equal(alert.rule, "high");
  assert.equal(alert.title, ALERT_RULES.high.title);
  assert.deepEqual([alert.meterId, alert.userId, alert.zoneId, alert.severity], ["M1", "C1", "Z001", "Critical"]);
  assert.match(alert.message, /26\.4 kWh .* threshold is 20 kWh/);
});

test("low consumption is checked only on a complete previous day", () => {
  const dailyRows = [...days("M1", "2026-12-03", 6), { meterId: "M1", date: "2026-12-09", units: 4 }, { meterId: "M1", date: TODAY, units: 1 }];
  const partial = evaluateAlerts({ meters: [meter("M1", "C1")], dailyRows, hourlyRows: fullDay("M1", "2026-12-09").slice(0, 10), settings, today: TODAY });
  assert.deepEqual(partial.map((a) => a.rule), []);
  const complete = evaluateAlerts({ meters: [meter("M1", "C1")], dailyRows, hourlyRows: fullDay("M1", "2026-12-09"), settings, today: TODAY });
  assert.deepEqual(complete.map((a) => a.rule), ["low"]);
});

test("abnormal frequency flags a meter that misses readings the rest of the zone received", () => {
  const dailyRows = [...days("M1", "2026-12-03", 8), ...days("M2", "2026-12-03", 3)];
  const alerts = evaluateAlerts({ meters: [meter("M1", "C1"), meter("M2", "C2")], dailyRows, settings, today: TODAY });
  assert.deepEqual(alerts.map((a) => [a.meterId, a.rule]), [["M2", "frequency"]]);
  assert.match(alerts[0].message, /Only 3 readings .* expected at least 8/);
});

test("a gap affecting the whole zone is not reported as abnormal frequency", () => {
  // History until 26 Nov, then readings resume on 10 Dec for every meter
  const dailyRows = [...days("M1", "2026-11-19", 8), ...days("M2", "2026-11-19", 8), { meterId: "M1", date: TODAY, units: 1 }, { meterId: "M2", date: TODAY, units: 1 }];
  assert.deepEqual(evaluateAlerts({ meters: [meter("M1", "C1"), meter("M2", "C2")], dailyRows, settings, today: TODAY }), []);
});

test("inactive meter is reported after the zone's inactivity duration", () => {
  const dailyRows = [...days("M1", "2026-12-03", 8), { meterId: "M2", date: "2026-11-01", units: 12 }];
  const alerts = evaluateAlerts({ meters: [meter("M1", "C1"), meter("M2", "C2")], dailyRows, settings, today: TODAY });
  assert.deepEqual(alerts.filter((a) => a.rule === "inactive").map((a) => [a.meterId, a.message]), [["M2", "No reading has been received for 39 days."]]);
});

test("duplicate prevention: no second alert while one is Open or Acknowledged, a new one after Resolved", () => {
  const candidate = { meterId: "M1", userId: "C1", zoneId: "Z001", rule: "high", ...ALERT_RULES.high, message: "x" };
  const existing = (status) => [{ id: "A1", meterId: "M1", title: ALERT_RULES.high.title, status }];
  assert.equal(planNewAlerts([candidate], existing("Open")).length, 0);
  assert.equal(planNewAlerts([candidate], existing("Acknowledged")).length, 0);
  assert.equal(planNewAlerts([candidate], existing("Resolved")).length, 1);
  assert.equal(planNewAlerts([candidate, { ...candidate }], []).length, 1);
});

test("each alert notifies only its own customer, with the meter reference", () => {
  const alert = buildAlertRecord({ meterId: "M1", userId: "C1", zoneId: "Z001", rule: "high", ...ALERT_RULES.high, message: "26.4 kWh" }, Date.parse("2026-12-10T05:00:00Z"), "AUTO-1");
  assert.equal(alert.status, "Open");
  const notification = buildAlertNotification(alert);
  assert.deepEqual(
    [notification.id, notification.userId, notification.type, notification.meterId, notification.alertId, notification.isRead],
    ["N-ALERT-AUTO-1", "C1", "MeterAlert", "M1", "AUTO-1", false]
  );
});

test("due reminders: once per unpaid bill, active customers only", () => {
  const bills = [
    { id: "B1", userId: "C1", meterId: "M1", month: "November 2026", amount: 2629, dueDate: TODAY, status: "Pending" },
    { id: "B2", userId: "C1", month: "November 2026", amount: 10, dueDate: TODAY, status: "Paid" },
    { id: "B3", userId: "C2", month: "November 2026", amount: 10, dueDate: TODAY, status: "Pending" },
    { id: "B4", userId: "C1", month: "December 2026", amount: 10, dueDate: "2027-01-12", status: "Pending" },
    { id: "B5", userId: "C1", month: "November 2026", amount: 10, dueDate: "2026-12-12", status: "Overdue" },
  ];
  const reminders = planDueReminders(bills, [{ type: "PaymentReminder", billId: "B5" }], TODAY, Date.now(), new Set(["C1"]));
  assert.deepEqual(reminders.map((r) => [r.id, r.userId, r.title]), [["N-DUE-B1", "C1", "Bill due today"]]);
  assert.match(reminders[0].message, /₹2,629\.00 is due today/);
});

test("runAutomaticChecks writes each new alert with one notification and skips existing ones", async () => {
  const now = new Date(`${TODAY}T12:00:00`).getTime();
  const tables = {
    users: [{ id: "C1", role: "Customer", status: "Active" }, { id: "C2", role: "Customer", status: "Active" }],
    meters: [meter("M1", "C1"), meter("M2", "C2")],
    settings,
    alerts: [{ id: "A1", meterId: "M1", title: ALERT_RULES.high.title, status: "Open" }],
    dailyData: [...days("M1", "2026-12-03", 7), { meterId: "M1", date: TODAY, units: 30 }, ...days("M2", "2026-12-03", 7), { meterId: "M2", date: TODAY, units: 30 }],
    hourlyReadings: [],
    bills: [],
    notifications: [],
  };
  const created = [];
  const db = {
    list: async (collection) => tables[collection],
    create: async (collection, body) => { created.push([collection, body]); return body; },
  };
  let id = 0;
  const result = await runAutomaticChecks(db, { now, newId: () => `AUTO-${++id}` });
  assert.deepEqual(result, { alerts: 1, notifications: 1, reminders: 0, failed: 0, errors: [] });
  assert.deepEqual(created.map(([collection, body]) => [collection, body.meterId, body.userId]), [
    ["alerts", "M2", "C2"],
    ["notifications", "M2", "C2"],
  ]);
});
