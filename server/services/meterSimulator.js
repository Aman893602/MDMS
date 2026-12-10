// MDMS Phase 3 - centralized live meter reading simulator.
//
// The simulator keeps the live state of every eligible meter in memory and
// advances it on every tick. Ticks never write to JSON Server: each JSON Server
// write re-serializes the whole db.json (about 11 MB, ~60 ms of blocking CPU),
// so readings are persisted in periodic checkpoints instead.
//
// Reading semantics (verified against db.json):
// - dailyData.reading      cumulative register at the end of the day; units is
//                          the delta from the previous day's register.
// - hourlyReadings.reading cumulative register at the end of the hour for rows
//                          written by this simulator. The Phase 2 "P2-*" fixture
//                          rows use a synthetic counter, so hourly readings are
//                          never used as a register baseline.
// - meters.lastReading     cumulative register, but may be stale. Used only for
//                          meters that have no dailyData history.

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

// Fleet-wide hourly load shape taken from the 2026-11-25 cumulative hourly
// readings of all 48 metered customers (sum of units per hour), normalized so
// the 24 weights add up to 1.
const FLEET_HOURLY_UNITS = [
  13.9, 17.7, 14.7, 16.6, 15.9, 15.4, 35.5, 29.7, 37.3, 28.4, 28.2, 20.9,
  27.8, 21.8, 26.5, 23.4, 24.8, 25.2, 30.9, 36.4, 29.0, 37.8, 28.2, 28.2,
];
const FLEET_TOTAL = FLEET_HOURLY_UNITS.reduce((sum, value) => sum + value, 0);
export const HOURLY_PROFILE = FLEET_HOURLY_UNITS.map((value) => value / FLEET_TOTAL);

export const DEFAULTS = {
  noise: 0.15, // +/-15% variation per tick
  spikeProbability: 0.03, // ~3% of ticks
  spikeMin: 2,
  spikeMax: 4,
  maxGapMs: 2 * 60 * 1000, // longer pauses (sleep, outage) are not back-filled
  averageWindowDays: 30,
  fallbackDailyKwh: 12.3,
  fallbackRate: 8,
};

const round = (value, digits) => Number(Number(value).toFixed(digits));
const pad = (value) => String(value).padStart(2, "0");

// Local calendar date (YYYY-MM-DD) and hour label (HH:00), matching the
// existing records and the frontend's local-date grouping.
export const localDateKey = (ms) => {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
export const localHourLabel = (ms) => `${pad(new Date(ms).getHours())}:00`;
const nextHourStart = (ms) => {
  const date = new Date(ms);
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return date.getTime();
};

// Bills follow B-{userId}-{YYYY-MM}. Only the id is referenced; no bill or
// billDays record is ever created here.
export const billIdFor = (userId, dateKey) => `B-${userId}-${dateKey.slice(0, 7)}`;

export function isEligible(meter, usersById) {
  if (!meter || String(meter.status).toLowerCase() !== "active") return false;
  const user = usersById.get(meter.userId);
  return Boolean(
    user && user.role === "Customer" && String(user.status).toLowerCase() === "active"
  );
}

const byDateAsc = (a, b) => String(a.date).localeCompare(String(b.date));

// Baseline register: latest dailyData reading (cumulative, chain-verified),
// otherwise meters.lastReading. Hourly readings are deliberately ignored.
export function resolveBaseline(meter, dailyRows = []) {
  const rows = dailyRows.filter((row) => row.meterId === meter.id && Number.isFinite(Number(row.reading)));
  if (rows.length > 0) {
    const latest = [...rows].sort(byDateAsc).at(-1);
    return { register: Number(latest.reading), source: "dailyData", date: latest.date };
  }
  return {
    register: Number(meter.lastReading ?? 0),
    source: "meters.lastReading",
    date: meter.lastReadingDate ?? null,
  };
}

// Consumption statistics per tariff category, used for meters without history.
export function tariffStats(meters, dailyRows, windowDays = DEFAULTS.averageWindowDays) {
  const rowsByMeter = groupBy(dailyRows, (row) => row.meterId);
  const groups = new Map();
  for (const meter of meters) {
    const rows = (rowsByMeter.get(meter.id) ?? []).sort(byDateAsc).slice(-windowDays);
    if (rows.length === 0) continue;
    const entry = groups.get(meter.tariffCategory) ?? { daily: [], rates: [] };
    entry.daily.push(rows.reduce((sum, row) => sum + Number(row.units || 0), 0) / rows.length);
    const rate = rateFromRows(rows);
    if (rate !== null) entry.rates.push(rate);
    groups.set(meter.tariffCategory, entry);
  }
  const stats = new Map();
  for (const [category, entry] of groups) {
    stats.set(category, {
      dailyKwh: entry.daily.reduce((a, b) => a + b, 0) / entry.daily.length,
      rate: median(entry.rates),
    });
  }
  return stats;
}

function rateFromRows(sortedRows) {
  for (let i = sortedRows.length - 1; i >= 0; i--) {
    const { units, cost } = sortedRows[i];
    if (Number(units) > 0 && Number.isFinite(Number(cost))) return Number(cost) / Number(units);
  }
  return null;
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function groupBy(items, keyOf) {
  const map = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

export const hourKey = (meterId, date, hour) => `${meterId}|${date}|${hour}`;
export const dayKey = (meterId, date) => `${meterId}|${date}`;

export function createState() {
  return {
    meters: new Map(),
    rowIds: { hourly: new Map(), daily: new Map() },
    tariff: new Map(),
  };
}

// Create the in-memory state for one meter. Existing rows for today (from an
// earlier run) are resumed so units continue rather than restart.
export function initMeterState(state, meter, { dailyRows = [], todayHourlyRows = [], now = Date.now() } = {}) {
  const ownDaily = dailyRows.filter((row) => row.meterId === meter.id).sort(byDateAsc);
  const baseline = resolveBaseline(meter, ownDaily);
  const recent = ownDaily.slice(-DEFAULTS.averageWindowDays);
  const tariff = state.tariff.get(meter.tariffCategory);

  const meterState = {
    meterId: meter.id,
    userId: meter.userId,
    zoneId: meter.zoneId,
    tariffCategory: meter.tariffCategory,
    register: baseline.register,
    baselineSource: baseline.source,
    avgDailyKwh:
      recent.length > 0
        ? recent.reduce((sum, row) => sum + Number(row.units || 0), 0) / recent.length
        : tariff?.dailyKwh ?? DEFAULTS.fallbackDailyKwh,
    rate: rateFromRows(recent) ?? tariff?.rate ?? DEFAULTS.fallbackRate,
    active: true,
    lastTickAt: now,
    lastSynced: null,
    hours: new Map(),
    days: new Map(),
    meterVersion: 0,
    meterSavedVersion: 0,
  };

  const today = localDateKey(now);
  const todayDaily = ownDaily.find((row) => row.date === today);
  if (todayDaily) {
    state.rowIds.daily.set(dayKey(meter.id, today), todayDaily.id);
    meterState.days.set(today, bucket(today, null, Number(todayDaily.units || 0), Number(todayDaily.reading)));
  }
  for (const row of todayHourlyRows.filter((item) => item.meterId === meter.id && item.date === today)) {
    state.rowIds.hourly.set(hourKey(meter.id, row.date, row.hour), row.id);
    meterState.hours.set(`${row.date}|${row.hour}`, bucket(row.date, row.hour, Number(row.units || 0), Number(row.reading)));
  }

  state.meters.set(meter.id, meterState);
  return meterState;
}

function bucket(date, hour, units, reading) {
  return { date, hour, units, reading, version: 0, savedVersion: 0 };
}

// Reconcile eligibility with the latest users/meters lists. Returns the meters
// that need initialising (they are new to the state).
export function syncEligibility(state, meters, users, now = Date.now()) {
  const usersById = new Map(users.map((user) => [user.id, user]));
  const toInitialise = [];
  const skipped = [];
  for (const meter of meters) {
    const eligible = isEligible(meter, usersById);
    const existing = state.meters.get(meter.id);
    if (!eligible) {
      if (existing) existing.active = false;
      skipped.push(meter.id);
      continue;
    }
    if (!existing) {
      toInitialise.push(meter);
    } else if (!existing.active || existing.userId !== meter.userId) {
      // Reactivated (or re-assigned): resume from now, never back-fill.
      existing.active = true;
      existing.userId = meter.userId;
      existing.lastTickAt = now;
    }
  }
  const knownIds = new Set(meters.map((meter) => meter.id));
  for (const meterState of state.meters.values()) {
    if (!knownIds.has(meterState.meterId)) meterState.active = false;
  }
  return { toInitialise, skipped };
}

// Energy (kWh) for one meter over [fromMs, toMs), split at hour boundaries.
export function consumptionSegments(meterState, fromMs, toMs, rng = Math.random) {
  if (toMs <= fromMs) return { segments: [], spike: false };
  const noise = 1 + (rng() * 2 - 1) * DEFAULTS.noise;
  const spike =
    rng() < DEFAULTS.spikeProbability
      ? DEFAULTS.spikeMin + rng() * (DEFAULTS.spikeMax - DEFAULTS.spikeMin)
      : 1;
  const segments = [];
  let cursor = fromMs;
  while (cursor < toMs) {
    const end = Math.min(nextHourStart(cursor), toMs);
    const hourIndex = new Date(cursor).getHours();
    const kwh = meterState.avgDailyKwh * HOURLY_PROFILE[hourIndex] * ((end - cursor) / HOUR_MS) * noise * spike;
    segments.push({ date: localDateKey(cursor), hour: localHourLabel(cursor), kwh, endMs: end });
    cursor = end;
  }
  return { segments, spike: spike > 1 };
}

// Advance every active meter to `now`. Never touches JSON Server.
export function applyTick(state, now = Date.now(), rng = Math.random) {
  const summary = { meters: 0, kwh: 0, spikes: 0, capped: 0 };
  for (const meterState of state.meters.values()) {
    if (!meterState.active) continue;
    let from = meterState.lastTickAt;
    if (now - from > DEFAULTS.maxGapMs) {
      // The process was paused; do not invent readings for the pause.
      from = now - DEFAULTS.maxGapMs;
      summary.capped++;
    }
    const { segments, spike } = consumptionSegments(meterState, from, now, rng);
    for (const segment of segments) {
      meterState.register += segment.kwh;
      const hourBucketKey = `${segment.date}|${segment.hour}`;
      const hourBucket = meterState.hours.get(hourBucketKey) ?? bucket(segment.date, segment.hour, 0, meterState.register);
      hourBucket.units += segment.kwh;
      hourBucket.reading = meterState.register;
      hourBucket.version++;
      meterState.hours.set(hourBucketKey, hourBucket);

      const dayBucket = meterState.days.get(segment.date) ?? bucket(segment.date, null, 0, meterState.register);
      dayBucket.units += segment.kwh;
      dayBucket.reading = meterState.register;
      dayBucket.version++;
      meterState.days.set(segment.date, dayBucket);
      summary.kwh += segment.kwh;
    }
    meterState.lastTickAt = now;
    meterState.lastSynced = new Date(now).toISOString();
    meterState.meterVersion++;
    summary.meters++;
    if (spike) summary.spikes++;
  }
  return summary;
}

// Rows and patches that changed since the last successful checkpoint.
export function buildCheckpoint(state) {
  const ops = [];
  for (const meterState of state.meters.values()) {
    for (const [key, item] of meterState.hours) {
      if (item.version === item.savedVersion) continue;
      ops.push({
        kind: "hourly",
        meterId: meterState.meterId,
        bucketKey: key,
        version: item.version,
        rowKey: hourKey(meterState.meterId, item.date, item.hour),
        query: { meterId: meterState.meterId, date: item.date, hour: item.hour },
        body: {
          userId: meterState.userId,
          meterId: meterState.meterId,
          date: item.date,
          hour: item.hour,
          reading: round(item.reading, 3),
          units: round(item.units, 3),
        },
      });
    }
    for (const [date, item] of meterState.days) {
      if (item.version === item.savedVersion) continue;
      const units = round(item.units, 2);
      ops.push({
        kind: "daily",
        meterId: meterState.meterId,
        bucketKey: date,
        version: item.version,
        rowKey: dayKey(meterState.meterId, date),
        query: { meterId: meterState.meterId, date },
        body: {
          billId: billIdFor(meterState.userId, date),
          userId: meterState.userId,
          meterId: meterState.meterId,
          date,
          reading: round(item.reading, 2),
          units,
          cost: round(units * meterState.rate, 2),
          notes: "Live simulator reading",
        },
      });
    }
    if (meterState.meterVersion !== meterState.meterSavedVersion && meterState.lastSynced) {
      ops.push({
        kind: "meter",
        meterId: meterState.meterId,
        version: meterState.meterVersion,
        body: {
          lastReading: round(meterState.register, 2),
          lastReadingDate: localDateKey(Date.parse(meterState.lastSynced)),
          lastSynced: meterState.lastSynced,
        },
      });
    }
  }
  return ops;
}

export function markSaved(state, op) {
  const meterState = state.meters.get(op.meterId);
  if (!meterState) return;
  if (op.kind === "meter") {
    meterState.meterSavedVersion = Math.max(meterState.meterSavedVersion, op.version);
    return;
  }
  const item = (op.kind === "hourly" ? meterState.hours : meterState.days).get(op.bucketKey);
  if (item) item.savedVersion = Math.max(item.savedVersion, op.version);
}

// Drop saved buckets from previous days so memory stays bounded.
export function pruneState(state, now = Date.now()) {
  const today = localDateKey(now);
  const yesterday = localDateKey(now - DAY_MS);
  for (const meterState of state.meters.values()) {
    for (const [key, item] of meterState.hours) {
      if (item.date < today && item.version === item.savedVersion) {
        meterState.hours.delete(key);
        state.rowIds.hourly.delete(hourKey(meterState.meterId, item.date, item.hour));
      }
    }
    for (const [date, item] of meterState.days) {
      if (date < yesterday && item.version === item.savedVersion) {
        meterState.days.delete(date);
        state.rowIds.daily.delete(dayKey(meterState.meterId, date));
      }
    }
  }
}

// Live data for exactly one customer's meters.
export function liveSnapshotForUser(state, userId, now = Date.now()) {
  const today = localDateKey(now);
  const meters = [];
  for (const meterState of state.meters.values()) {
    if (meterState.userId !== userId) continue;
    const day = meterState.days.get(today);
    meters.push({
      meterId: meterState.meterId,
      active: meterState.active,
      register: round(meterState.register, 3),
      lastSynced: meterState.lastSynced,
      today: day ? { date: today, units: round(day.units, 2), reading: round(day.reading, 2) } : null,
      hours: [...meterState.hours.values()]
        .filter((item) => item.date === today)
        .sort((a, b) => a.hour.localeCompare(b.hour))
        .map((item) => ({ date: item.date, hour: item.hour, units: round(item.units, 3), reading: round(item.reading, 3) })),
    });
  }
  return { userId, generatedAt: new Date(now).toISOString(), meters };
}

// ---------------------------------------------------------------------------
// JSON Server access (same fetch + DB_URL approach as server/routes).
// ---------------------------------------------------------------------------

export function createDbClient(dbUrl, fetchImpl = fetch) {
  const request = async (path, options = {}) => {
    const response = await fetchImpl(`${dbUrl}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    });
    if (!response.ok) throw new Error(`${options.method ?? "GET"} ${path} failed with ${response.status}`);
    return response.json();
  };
  const query = (params) => new URLSearchParams(params).toString();
  return {
    list: (collection, params = {}) => request(`/${collection}${Object.keys(params).length ? `?${query(params)}` : ""}`),
    create: (collection, body) => request(`/${collection}`, { method: "POST", body: JSON.stringify(body) }),
    patch: (collection, id, body) =>
      request(`/${collection}/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
  };
}

// Load users, meters, history and today's rows; build the initial state.
export async function loadState(db, now = Date.now()) {
  const today = localDateKey(now);
  const [users, meters, dailyRows, todayHourly] = await Promise.all([
    db.list("users", { role: "Customer" }),
    db.list("meters"),
    db.list("dailyData"),
    db.list("hourlyReadings", { date: today }),
  ]);
  const state = createState();
  state.tariff = tariffStats(meters, dailyRows);
  const { toInitialise, skipped } = syncEligibility(state, meters, users, now);
  for (const meter of toInitialise) {
    initMeterState(state, meter, { dailyRows, todayHourlyRows: todayHourly, now });
  }
  return { state, skipped };
}

// Pick up status changes; initialise meters that became eligible.
export async function refreshEligibility(db, state, now = Date.now()) {
  const [users, meters] = await Promise.all([db.list("users", { role: "Customer" }), db.list("meters")]);
  const { toInitialise, skipped } = syncEligibility(state, meters, users, now);
  const today = localDateKey(now);
  for (const meter of toInitialise) {
    const [dailyRows, todayHourly] = await Promise.all([
      db.list("dailyData", { meterId: meter.id }),
      db.list("hourlyReadings", { meterId: meter.id, date: today }),
    ]);
    initMeterState(state, meter, { dailyRows, todayHourlyRows: todayHourly, now });
  }
  return { added: toInitialise.map((meter) => meter.id), skipped };
}

// Write a checkpoint one request at a time so JSON Server can keep serving
// reads in between. JSON Server assigns random ids on POST, so an existing row
// is looked up by its natural key before creating, which prevents duplicates.
export async function persistCheckpoint(db, state, ops) {
  const result = { written: 0, created: 0, failed: 0, errors: [] };
  for (const op of ops) {
    try {
      if (op.kind === "meter") {
        await db.patch("meters", op.meterId, op.body);
      } else {
        const collection = op.kind === "hourly" ? "hourlyReadings" : "dailyData";
        const ids = op.kind === "hourly" ? state.rowIds.hourly : state.rowIds.daily;
        let id = ids.get(op.rowKey);
        if (!id) {
          const existing = await db.list(collection, op.query);
          id = existing[0]?.id;
        }
        if (id) {
          await db.patch(collection, id, op.body);
        } else {
          const created = await db.create(collection, op.body);
          id = created.id;
          result.created++;
        }
        ids.set(op.rowKey, id);
      }
      markSaved(state, op);
      result.written++;
    } catch (error) {
      result.failed++;
      if (result.errors.length < 3) result.errors.push(error.message);
    }
  }
  return result;
}
