import { readFile, writeFile } from 'node:fs/promises';

// Add enterprise summaries to existing fixtures. Safe to run repeatedly.
// This script runs during development, never from a page or a form submission.
const databasePath = new URL('../db.json', import.meta.url);
const db = JSON.parse(await readFile(databasePath, 'utf8'));
const zoneName = (id) => db.zones.find((zone) => zone.id === id)?.name ?? 'All zones';
const userName = (id) => db.users.find((user) => user.id === id)?.name ?? id;
for (const zone of db.zones) {
  const meters = db.meters.filter((meter) => meter.zoneId === zone.id);
  zone.adminName = userName(zone.adminId);
  zone.meterCount = meters.length;
  zone.activeMeterCount = meters.filter((meter) => meter.status === 'Active').length;
  zone.customerCount = db.users.filter(
    (user) => user.zoneId === zone.id && user.role === 'Customer',
  ).length;
}
for (const user of db.users) user.zoneName = zoneName(user.zoneId);
for (const meter of db.meters) {
  meter.customerId = meter.userId ?? meter.ownerId;
  meter.ownerName = userName(meter.customerId);
  meter.zoneName = zoneName(meter.zoneId);
  meter.address =
    meter.address ||
    db.users.find((user) => user.id === meter.customerId)?.address ||
    zoneName(meter.zoneId);
}
for (const alert of db.alerts) alert.zoneName = zoneName(alert.zoneId);
for (const log of db.auditLogs) log.actorName = userName(log.actorId);
db.enterpriseZoneConsumption = db.zoneDashboardChart.map((chart) => ({
  id: chart.zoneId,
  zoneId: chart.zoneId,
  name: zoneName(chart.zoneId),
  averageMonthlyConsumption: Number(
    (chart.monthly.reduce((total, month) => total + month.units, 0) / chart.monthly.length).toFixed(
      2,
    ),
  ),
  monthly: chart.monthly,
}));
// Explicit mock yearly snapshots. The latest snapshot matches the user records.
const latestYear = String(Math.max(...db.bills.map((bill) => Number(bill.monthKey.slice(0, 4)))));
db.enterpriseUserStatistics = [
  {
    id: String(Number(latestYear) - 1),
    year: String(Number(latestYear) - 1),
    active: db.users.length,
    inactive: 0,
  },
  {
    id: latestYear,
    year: latestYear,
    active: db.users.filter((user) => user.status === 'Active').length,
    inactive: db.users.filter((user) => user.status !== 'Active').length,
  },
];
const settings = db.settings.find((item) => item.id === 'ES-001');
Object.assign(settings, {
  dataRetentionMonths: settings.dataRetentionMonths ?? 24,
  autoLogoutMinutes: settings.autoLogoutMinutes ?? 30,
  auditRetentionMonths: settings.auditRetentionMonths ?? 12,
  emailNotifications: settings.emailNotifications ?? true,
  smsNotifications: settings.smsNotifications ?? false,
});
await writeFile(databasePath, JSON.stringify(db, null, 2) + '\n');
console.log(
  `Prepared enterprise fixtures for ${db.zones.length} zones and ${db.meters.length} meters.`,
);
