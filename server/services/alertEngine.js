// MDMS Phase 3 - automatic meter alerts and customer reminders (server side).
//
// Run by the live simulator process (server/simulator.js) after each reading
// checkpoint, so the checks happen once on the server instead of in every
// browser. The rules, alert titles and zone threshold defaults are the same
// as the Zone Admin module (src/features/zone/services/alertService.ts and
// reportService.ts getZoneSettings), so both create and recognise the same
// alerts. Zone Admins keep acknowledging and resolving alerts as before.
//
// Rules (per active meter of an active customer, thresholds per zone):
// - High consumption   units of the zone's latest day, or the day before,
//                      above highConsumption (kWh/day).                Critical
// - Low consumption    units of the previous complete day (24 hourly readings)
//                      between 0 and lowConsumption (exclusive of 0).   Medium
// - Abnormal frequency fewer daily readings in the 7-day window than
//                      expected. Expected = min(abnormalFrequency, number of
//                      days on which the zone received any reading), so a
//                      gap affecting every meter (simulator or server down)
//                      is not blamed on individual meters.              High
// - Inactive meter     latest reading more than inactiveDuration days before
//                      the zone's latest reading.                    Critical
//
// Duplicates: a new alert is created only when the meter has no Open or
// Acknowledged alert with the same title (the Zone Admin's key). Checks run
// one at a time in a single simulator process. The Zone Admin dashboard still
// runs its own browser check; because JSON Server has no unique constraints,
// a check running at the very same moment in a browser could still add a
// second alert.
//
// Each new alert notifies the meter's customer once (MeterAlert). Unpaid bills
// due within REMINDER_DAYS get one PaymentReminder notification each.

const DAY_MS = 24 * 60 * 60 * 1000;
export const REMINDER_DAYS = 3;
export const SOURCE = "Automatic monitoring";

export const ALERT_RULES = {
  high: { title: "High consumption threshold crossed", severity: "Critical" },
  low: { title: "Low consumption threshold crossed", severity: "Medium" },
  frequency: { title: "Abnormal reading frequency", severity: "High" },
  inactive: { title: "Inactive meter detected", severity: "Critical" },
};

const pad = (value) => String(value).padStart(2, "0");
export const localDateKey = (ms) => {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
export const addDays = (dateKey, days) => {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

const ownerOf = (meter) => meter.customerId || meter.userId || meter.ownerId;

/** Same mapping and defaults as the Zone Admin getZoneSettings(). */
export function zoneThresholds(record) {
  if (!record) {
    // Zone Admin dashboard fallback when a zone has no settings record
    return { highConsumption: 500, lowConsumption: 10, abnormalFrequency: 5, inactiveDuration: 30 };
  }
  return {
    highConsumption: Number(record.highConsumption ?? record.alertThresholdKwh ?? 500),
    lowConsumption: Number(record.lowConsumption ?? 10),
    abnormalFrequency: Number(
      record.abnormalFrequency ?? Math.round((record.highConsumptionMultiplier ?? 1) * 5)
    ),
    inactiveDuration: Number(record.inactiveDuration ?? 30),
  };
}

/** Active meters whose owner is an active customer (as metered by the simulator). */
export function monitoredMeters(meters, users) {
  const customers = new Map(
    users.filter((user) => user.role === "Customer").map((user) => [user.id, user])
  );
  return meters.filter((meter) => {
    const owner = customers.get(ownerOf(meter));
    return (
      String(meter.status).toLowerCase() === "active" &&
      owner &&
      String(owner.status).toLowerCase() === "active"
    );
  });
}

/**
 * Pure rule evaluation. Returns alert candidates (not yet de-duplicated).
 * dailyRows: dailyData rows; hourlyRows: hourlyReadings rows (used only to
 * decide whether a day is complete); settings: zone settings records.
 */
export function evaluateAlerts({ meters, dailyRows, hourlyRows = [], settings = [], today }) {
  const candidates = [];
  const settingsByZone = new Map(settings.map((record) => [record.zoneId, record]));
  const hourCount = new Map();
  for (const row of hourlyRows) {
    const key = `${row.meterId}|${row.date}`;
    if (!hourCount.has(key)) hourCount.set(key, new Set());
    hourCount.get(key).add(row.hour);
  }

  const zones = new Map();
  for (const meter of meters) {
    if (!zones.has(meter.zoneId)) zones.set(meter.zoneId, []);
    zones.get(meter.zoneId).push(meter);
  }

  for (const [zoneId, zoneMeters] of zones) {
    const meterIds = new Set(zoneMeters.map((meter) => meter.id));
    const zoneRows = dailyRows.filter(
      (row) => meterIds.has(row.meterId) && row.date <= today && Number.isFinite(Number(row.units))
    );
    if (zoneRows.length === 0) continue;

    const anchor = zoneRows.reduce((latest, row) => (row.date > latest ? row.date : latest), "");
    const windowStart = addDays(anchor, -7);
    const previousDay = addDays(anchor, -1);
    const zoneDays = new Set(zoneRows.filter((row) => row.date >= windowStart).map((row) => row.date));
    const limits = zoneThresholds(settingsByZone.get(zoneId));
    const expectedReadings = Math.min(limits.abnormalFrequency, zoneDays.size);

    for (const meter of zoneMeters) {
      const rows = zoneRows.filter((row) => row.meterId === meter.id);
      const byDate = new Map(rows.map((row) => [row.date, Number(row.units)]));
      const base = { meterId: meter.id, userId: ownerOf(meter), zoneId, zoneName: meter.zoneName };
      const add = (rule, message, extra = {}) =>
        candidates.push({ ...base, rule, ...ALERT_RULES[rule], message, ...extra });

      for (const date of [anchor, previousDay]) {
        const units = byDate.get(date);
        if (units !== undefined && units > limits.highConsumption) {
          add("high", `${units.toFixed(1)} kWh consumed on ${date}; threshold is ${limits.highConsumption} kWh.`, { readingDate: date });
          break;
        }
      }

      const previousUnits = byDate.get(previousDay);
      const completeDay = (hourCount.get(`${meter.id}|${previousDay}`)?.size ?? 0) >= 24;
      if (completeDay && previousUnits > 0 && previousUnits <= limits.lowConsumption) {
        add("low", `${previousUnits.toFixed(1)} kWh consumed on ${previousDay}; low threshold is ${limits.lowConsumption} kWh.`, { readingDate: previousDay });
      }

      const recent = new Set(rows.filter((row) => row.date >= windowStart).map((row) => row.date)).size;
      if (recent < expectedReadings) {
        add("frequency", `Only ${recent} readings received in 7 days; expected at least ${expectedReadings}.`);
      }

      const latest = rows.reduce((max, row) => (row.date > max ? row.date : max), "");
      if (latest) {
        const idleDays = daysBetween(latest, anchor);
        if (idleDays > limits.inactiveDuration) {
          add("inactive", `No reading has been received for ${idleDays} days.`);
        }
      }
    }
  }

  return candidates;
}

const alertKey = (meterId, title) => `${meterId}:${title}`;

/** Drops candidates that already have an Open/Acknowledged alert (or repeat). */
export function planNewAlerts(candidates, existingAlerts) {
  const open = new Set(
    existingAlerts
      .filter((alert) => alert.status !== "Resolved")
      .map((alert) => alertKey(alert.meterId, alert.title))
  );
  const planned = [];
  for (const candidate of candidates) {
    const key = alertKey(candidate.meterId, candidate.title);
    if (open.has(key)) continue;
    open.add(key);
    planned.push(candidate);
  }
  return planned;
}

export function buildAlertRecord(candidate, now, id) {
  return {
    id,
    zoneId: candidate.zoneId,
    ...(candidate.zoneName ? { zoneName: candidate.zoneName } : {}),
    meterId: candidate.meterId,
    customerId: candidate.userId,
    userId: candidate.userId,
    title: candidate.title,
    message: candidate.message,
    severity: candidate.severity,
    status: "Open",
    createdAt: new Date(now).toISOString(),
    source: SOURCE,
    rule: candidate.rule,
  };
}

export function buildAlertNotification(alert) {
  return {
    id: `N-ALERT-${alert.id}`,
    userId: alert.userId,
    type: "MeterAlert",
    title: alert.title,
    message: `Meter ${alert.meterId}: ${alert.message}`,
    meterId: alert.meterId,
    alertId: alert.id,
    isRead: false,
    status: "Unread",
    createdAt: alert.createdAt,
  };
}

const formatRupees = (amount) =>
  `₹${Number(amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * One reminder per unpaid bill due today or within REMINDER_DAYS. When
 * activeCustomerIds is given, deactivated customers are not reminded.
 */
export function planDueReminders(bills, existingNotifications, today, now, activeCustomerIds = null) {
  const reminded = new Set(
    existingNotifications.filter((item) => item.type === "PaymentReminder" && item.billId).map((item) => item.billId)
  );
  const last = addDays(today, REMINDER_DAYS);
  return bills
    .filter(
      (bill) =>
        String(bill.status).toLowerCase() !== "paid" &&
        bill.dueDate >= today &&
        bill.dueDate <= last &&
        !reminded.has(bill.id) &&
        (!activeCustomerIds || activeCustomerIds.has(bill.userId))
    )
    .map((bill) => {
      const days = daysBetween(today, bill.dueDate);
      return {
        id: `N-DUE-${bill.id}`,
        userId: bill.userId,
        type: "PaymentReminder",
        title: days === 0 ? "Bill due today" : "Bill due soon",
        message: `Your ${bill.month} bill ${bill.id} of ${formatRupees(bill.amount)} is due ${
          days === 0 ? "today" : `on ${bill.dueDate}`
        }.`,
        billId: bill.id,
        meterId: bill.meterId,
        isRead: false,
        status: "Unread",
        createdAt: new Date(now).toISOString(),
      };
    });
}

/**
 * Loads the data, creates new alerts (each with one customer notification)
 * and due reminders. db: createDbClient() from meterSimulator.js.
 */
export async function runAutomaticChecks(db, { now = Date.now(), newId } = {}) {
  const today = localDateKey(now);
  const makeId = newId ?? (() => `AUTO-${globalThis.crypto.randomUUID()}`);
  const result = { alerts: 0, notifications: 0, reminders: 0, failed: 0, errors: [] };
  const fail = (error) => {
    result.failed++;
    if (result.errors.length < 3) result.errors.push(error.message);
  };

  const settings = await db.list("settings", { scope: "Zone" });
  // Enough history for the longest inactivity threshold plus the 7-day window.
  const historyDays =
    Math.max(30, ...settings.map((record) => zoneThresholds(record).inactiveDuration)) + 9;

  const [users, meters, alerts, dailyRows, hourlyRows, bills, reminders] = await Promise.all([
    db.list("users", { role: "Customer" }),
    db.list("meters"),
    db.list("alerts"),
    db.list("dailyData", { "date:gte": addDays(today, -historyDays) }),
    db.list("hourlyReadings", { "date:gte": addDays(today, -2) }),
    db.list("bills", { "dueDate:gte": today, "dueDate:lte": addDays(today, REMINDER_DAYS) }),
    db.list("notifications", { type: "PaymentReminder" }),
  ]);

  const candidates = evaluateAlerts({
    meters: monitoredMeters(meters, users),
    dailyRows,
    hourlyRows,
    settings,
    today,
  });

  for (const candidate of planNewAlerts(candidates, alerts)) {
    try {
      const alert = await db.create("alerts", buildAlertRecord(candidate, now, makeId()));
      result.alerts++;
      try {
        await db.create("notifications", buildAlertNotification(alert));
        result.notifications++;
      } catch (error) {
        fail(error);
      }
    } catch (error) {
      fail(error);
    }
  }

  const activeCustomerIds = new Set(
    users.filter((user) => String(user.status).toLowerCase() === "active").map((user) => user.id)
  );

  for (const reminder of planDueReminders(bills, reminders, today, now, activeCustomerIds)) {
    try {
      await db.create("notifications", reminder);
      result.reminders++;
    } catch (error) {
      fail(error);
    }
  }

  return result;
}
