// Pure calculations: no HTTP calls and no writes. Dates are ISO calendar dates.
export function periodRange(period, date) {
  if (!['day', 'week', 'month', 'year'].includes(period)) throw new Error('Invalid period.');
  const selected = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(+selected) || selected.toISOString().slice(0, 10) !== date) throw new Error('Invalid date.');
  const start = new Date(selected), end = new Date(selected);
  if (period === 'week') { start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7); end.setTime(+start); end.setUTCDate(end.getUTCDate() + 6); }
  if (period === 'month') { start.setUTCDate(1); end.setUTCMonth(end.getUTCMonth() + 1, 0); }
  if (period === 'year') { start.setUTCMonth(0, 1); end.setUTCMonth(11, 31); }
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}

export function aggregateReadings(readings, meters, zones, period, date) {
  const range = periodRange(period, date);
  const count = { day: 24, week: 7, month: 5, year: 12 }[period];
  const meterZone = new Map(meters.map(m => [m.id, m.zoneId]));
  const rows = Array.from({ length: count }, (_, i) => ({
    name: period === 'day' ? `${String(i).padStart(2, '0')}:00` : period === 'month' ? `Week ${i + 1}` : period === 'year' ? new Date(Date.UTC(2026, i, 1)).toLocaleString('en', { month: 'short', timeZone: 'UTC' }) : new Date(Date.parse(range.from) + i * 86400000).toISOString().slice(5),
    ...Object.fromEntries(zones.map(z => [z.id, 0])),
  }));
  let readingCount = 0;
  for (const reading of readings) {
    const zoneId = meterZone.get(reading.meterId);
    if (!zoneId || !zones.some(z => z.id === zoneId) || reading.date < range.from || reading.date > range.to) continue;
    const units = Number(reading.units);
    if (!Number.isFinite(units) || units < 0) continue;
    const day = Number(reading.date.slice(8, 10));
    const index = period === 'day' ? Number(String(reading.hour).slice(0, 2)) : period === 'week' ? Math.round((Date.parse(reading.date) - Date.parse(range.from)) / 86400000) : period === 'month' ? Math.floor((day - 1) / 7) : Number(reading.date.slice(5, 7)) - 1;
    if (!rows[index]) continue;
    rows[index][zoneId] += units;
    readingCount++;
  }
  const totals = zones.map(z => ({ id: z.id, name: z.name, units: Number(rows.reduce((sum, row) => sum + row[z.id], 0).toFixed(3)) }));
  for (const row of rows) for (const zone of zones) row[zone.id] = Number(row[zone.id].toFixed(3));
  return { period, date, ...range, rows, totals, readingCount };
}

export function userStatistics(users, now = new Date()) {
  const currentYear = now.getUTCFullYear();
  const firstYear = Math.min(currentYear, ...users.filter(u => u.createdAt).map(u => Number(u.createdAt.slice(0, 4))).filter(Number.isFinite));
  return Array.from({ length: currentYear - firstYear + 1 }, (_, index) => {
    const year = firstYear + index, cutoff = year === currentYear ? now.toISOString() : `${year}-12-31T23:59:59.999Z`;
    let active = 0, inactive = 0;
    for (const user of users) {
      if (!user.createdAt || user.createdAt > cutoff) continue;
      // Status history keeps earlier years correct after a later reactivation.
      const history = (user.statusHistory ?? []).filter(h => h.at <= cutoff).sort((a, b) => a.at.localeCompare(b.at));
      const status = history.at(-1)?.status ?? (user.deactivatedAt && user.deactivatedAt <= cutoff ? 'Inactive' : 'Active');
      if (status === 'Active') active++; else inactive++;
    }
    return { id: String(year), year: String(year), active, inactive };
  });
}
