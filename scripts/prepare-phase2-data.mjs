import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Add missing Phase 2 fixtures only. Existing passwords, readings and edits survive.
export function preparePhase2(db, today = new Date().toISOString().slice(0, 10)) {
  const year = Number(today.slice(0, 4));
  const coordinates = { Z001: [12.95, 74.84], Z002: [12.84, 74.86], Z003: [13.34, 74.75], Z004: [12.76, 75.2] };
  for (const [index, user] of db.users.entries()) {
    user.createdAt ??= `${year - 1}-${String(index % 9 + 1).padStart(2, '0')}-01T08:00:00.000Z`;
    user.deactivatedAt ??= user.status === 'Active' ? null : `${year}-01-15T08:00:00.000Z`;
    user.statusHistory ??= [
      { at: user.createdAt, status: 'Active' },
      ...(user.deactivatedAt ? [{ at: user.deactivatedAt, status: 'Inactive' }] : []),
    ];
  }
  for (const zone of db.zones) {
    const coords = coordinates[zone.id];
    if (coords) { zone.latitude ??= coords[0]; zone.longitude ??= coords[1]; }
    zone.adminName = db.users.find(u => u.id === zone.adminId)?.name || zone.adminName;
    zone.meterCount = db.meters.filter(m => m.zoneId === zone.id).length;
    zone.activeMeterCount = zone.status === 'Active' ? db.meters.filter(m => m.zoneId === zone.id && m.status === 'Active').length : 0;
    zone.customerCount = db.users.filter(u => u.zoneId === zone.id && u.role === 'Customer').length;
  }
  db.hourlyReadings ??= [];
  const keys = new Set(db.hourlyReadings.map(r => `${r.meterId}:${r.date}:${r.hour}`));
  const start = new Date(`${today}T00:00:00Z`); start.setUTCMonth(start.getUTCMonth() - 2, 1);
  let added = 0;
  // One existing customer meter per zone, each hour across three calendar months.
  for (const [index, zone] of db.zones.entries()) {
    const meter = db.meters.find(m => m.zoneId === zone.id);
    if (!meter) continue;
    for (let timestamp = +start; timestamp <= Date.parse(today); timestamp += 86400000) {
      const date = new Date(timestamp).toISOString().slice(0, 10);
      for (let hour = 0; hour < 24; hour++) {
        const time = `${String(hour).padStart(2, '0')}:00`;
        const key = `${meter.id}:${date}:${time}`;
        if (keys.has(key)) continue;
        const units = Number((0.18 + index * 0.07 + (hour >= 18 && hour <= 22 ? 0.85 : 0.25) + (Number(date.slice(8)) % 7) * 0.03).toFixed(3));
        db.hourlyReadings.push({ id: `P2-${meter.id}-${date}-${hour}`, userId: meter.customerId || meter.userId || meter.ownerId, meterId: meter.id, date, hour: time, units, reading: Number((meter.lastReading + added * 0.1).toFixed(3)) });
        keys.add(key); added++;
      }
    }
  }
  db.notifications ??= [];
  for (const user of db.users.filter(u => u.role === 'EnterpriseAdmin')) {
    const id = `P2-WELCOME-${user.id}`;
    if (!db.notifications.some(n => n.id === id)) db.notifications.push({ id, userId: user.id, type: 'MeterAlert', title: 'Enterprise workspace ready', message: 'Manage zones, meters and accounts. Review the audit log after saving a change.', isRead: false, status: 'Unread', createdAt: `${today}T08:00:00.000Z` });
  }
  return { readingsAdded: added, zones: db.zones.length, users: db.users.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const databasePath = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../db.json', import.meta.url));
  const db = JSON.parse(await readFile(databasePath, 'utf8'));
  const summary = preparePhase2(db);
  await writeFile(databasePath, JSON.stringify(db, null, 2) + '\n');
  console.log('Phase 2 fixtures prepared:', summary);
}
