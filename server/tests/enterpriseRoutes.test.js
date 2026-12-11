import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { before, after, beforeEach, test, mock } from 'node:test';
import express from 'express';

let data, emails, failEmail, failAudit, failDelete, apiServer, dbServer, base;
mock.module('../services/emailService.js', { namedExports: { sendEmail: async message => { if (failEmail) throw new Error('Test email failure'); emails.push(message); } } });
before(async () => {
  const database = express(); database.use(express.json());
  database.get('/:collection', (req, res) => {
    let rows = data[req.params.collection] || [];
    for (const [filter, value] of Object.entries(req.query)) {
      const [field, op] = filter.split(':');
      rows = rows.filter(r => op === 'gte' ? r[field] >= value : op === 'lte' ? r[field] <= value : op === 'lt' ? r[field] < value : String(r[field]) === value);
    }
    res.json(rows);
  });
  database.get('/:collection/:id', (req, res) => { const value = data[req.params.collection]?.find(r => r.id === req.params.id); value ? res.json(value) : res.sendStatus(404); });
  database.post('/:collection', (req, res) => {
    if (failAudit && req.params.collection === 'auditLogs') return res.sendStatus(503);
    const value = { ...req.body, id: randomUUID() };
    (data[req.params.collection] ??= []).push(value); res.status(201).json(value);
  });
  database.patch('/:collection/:id', (req, res) => {
    const value = data[req.params.collection]?.find(r => r.id === req.params.id);
    if (!value) return res.sendStatus(404); Object.assign(value, req.body); res.json(value);
  });
  database.put('/:collection/:id', (req, res) => { const rows = data[req.params.collection]; const index = rows.findIndex(r => r.id === req.params.id); rows[index] = req.body; res.json(req.body); });
  database.delete('/:collection/:id', (req, res) => { if (req.params.id === failDelete) return res.sendStatus(503); data[req.params.collection] = data[req.params.collection].filter(r => r.id !== req.params.id); res.json({}); });
  dbServer = database.listen(0, '127.0.0.1'); await once(dbServer, 'listening');
  process.env.DB_URL = `http://127.0.0.1:${dbServer.address().port}`;
  const { default: routes } = await import('../routes/enterpriseRoutes.js');
  const { default: activity } = await import('../routes/activityRoutes.js');
  const app = express(); app.use(express.json()); app.use('/api/enterprise', routes); app.use('/api/activity', activity);
  apiServer = app.listen(0, '127.0.0.1'); await once(apiServer, 'listening');
  base = `http://127.0.0.1:${apiServer.address().port}/api/enterprise`;
});
beforeEach(() => {
  data = {
    users: [
      { id: 'EA1', role: 'EnterpriseAdmin', status: 'Active', name: 'Enterprise', email: 'enterprise@example.test', phone: '9876543210', password: 'OldPassword1' },
      { id: 'C1', role: 'Customer', status: 'Active', name: 'Customer One', email: 'customer@example.test', phone: '9876543210', zoneId: 'Z1', createdAt: '2025-01-01T00:00:00.000Z' },
    ],
    zones: [{ id: 'Z1', name: 'North', status: 'Active', adminId: 'ZA1', latitude: 13, longitude: 74 }],
    meters: [{ id: 'M1', zoneId: 'Z1', userId: 'C1', ownerId: 'C1', customerId: 'C1', status: 'Active', meterNumber: 'MTR1' }],
    alerts: [], auditLogs: [], notifications: [], hourlyReadings: [], bills: [], billDays: [], payments: [], messages: [], dailyData: [], notificationPreferences: [], settings: [{ id: 'ES-001', timezone: 'Asia/Kolkata', currency: 'INR', emailNotifications: true, smsNotifications: false, dataRetentionMonths: 24, auditRetentionMonths: 12 }],
  };
  emails = []; failEmail = false; failAudit = false; failDelete = null;
});
after(async () => { for (const server of [apiServer, dbServer]) if (server) await new Promise(resolve => server.close(resolve)); });
async function request(path, body, method = 'PATCH', actor = 'EA1') {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-User-Id': actor }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json() };
}
const newZone = { name: 'Central', location: 'Udupi', pincode: '576101', description: 'Central service area', latitude: 13.34, longitude: 74.75, adminName: 'New Admin', adminEmail: 'new@example.test', adminPhone: '9876543210' };

test('concurrent bill generation is idempotent with exact daily costs and preference-aware notifications', async () => {
  const { generateBills } = await import('../services/phase3Service.js');
  data.hourlyReadings.push({ id: 'R1', meterId: 'M1', date: '2026-11-01', units: 256 });
  data.notificationPreferences.push({ id: 'P1', userId: 'C1', emailEnabled: false, smsEnabled: true });
  const results = await Promise.all([1, 2].map(() => generateBills('2026-11', data.users[0], new Date('2026-12-01T00:00:00Z'))));
  assert.deepEqual(results.map(r => r.generated).sort(), [0, 1]);
  assert.equal(data.bills.length, 1); assert.equal(data.bills[0].amount, 1276.8); assert.equal(data.bills[0].status, 'Pending');
  assert.equal(data.billDays.length, 30); assert.equal(Math.round(data.billDays.reduce((s, d) => s + d.cost, 0) * 100), 127680);
  assert.equal(data.notifications.length, 1);
  assert.equal(data.messages.find(m => m.channel === 'email').status, 'Disabled');
  assert.equal(data.messages.find(m => m.channel === 'sms').status, 'Queued');
});
test('generation refuses current/invalid months and preserves existing legacy bills', async () => {
  assert.equal((await request('/billing/generate', { month: '9999-12' }, 'POST')).status, 400);
  assert.equal((await request('/billing/generate', { month: 'bad' }, 'POST')).status, 400);
  data.bills.push({ id: 'OLD', meterId: 'M1', month: 'January 2020', amount: 123, status: 'Paid' });
  const response = await request('/billing/generate', { month: '2020-01' }, 'POST');
  assert.equal(response.status, 200); assert.equal(response.body.skipped, 1); assert.equal(data.bills[0].amount, 123);
});
test('bill generation rolls back all records when audit cannot be stored', async () => {
  failAudit = true;
  const response = await request('/billing/generate', { month: '2020-01' }, 'POST');
  assert.ok(response.status >= 500);
  for (const collection of ['bills', 'billDays', 'notifications', 'messages']) assert.deepEqual(data[collection], []);
});
test('overdue job applies one flat fee, preserves paid bills and deduplicates reminders', async () => {
  const { updateDueBills } = await import('../services/phase3Service.js');
  data.bills.push({ id: 'B1', userId: 'C1', status: 'Pending', amount: 1276.8, dueDate: '2026-12-12' }, { id: 'B2', userId: 'C1', status: 'Paid', amount: 100, dueDate: '2026-12-12' });
  data.billDays.push({ id: 'D1', billId: 'B1', date: '2026-11-30', cost: 1276.8 });
  await updateDueBills(new Date('2026-12-13T00:00:00Z')); await updateDueBills(new Date('2026-12-14T00:00:00Z'));
  assert.equal(data.bills[0].amount, 1301.8); assert.equal(data.bills[0].lateFee, 25);
  assert.equal(data.billDays[0].cost, 1301.8); assert.equal(data.bills[1].amount, 100); assert.equal(data.notifications.length, 1);
});
test('outbox captures email content, respects changed preferences and simulates SMS', async () => {
  const { deliverMessages } = await import('../services/phase3Service.js');
  data.notificationPreferences.push({ id: 'P1', userId: 'C1', emailEnabled: true, smsEnabled: true });
  data.messages.push({ id: 'E1', userId: 'C1', channel: 'email', status: 'Queued', title: 'Bill', content: 'Amount due' }, { id: 'S1', userId: 'C1', channel: 'sms', status: 'Queued' });
  await deliverMessages(); await deliverMessages();
  assert.equal(emails.length, 1); assert.equal(emails[0].text, 'Amount due'); assert.equal(data.messages[1].status, 'Simulated');
  data.messages.push({ id: 'E2', userId: 'C1', channel: 'email', status: 'Queued' });
  data.notificationPreferences[0].emailEnabled = false; await deliverMessages();
  assert.equal(data.messages[2].status, 'Disabled'); assert.equal(emails.length, 1);
});
test('failed outbox delivery does not undo a saved bill or claim sent status', async () => {
  const { generateBills, deliverMessages } = await import('../services/phase3Service.js');
  await generateBills('2020-01', data.users[0]); failEmail = true; await deliverMessages();
  assert.equal(data.bills.length, 1); assert.equal(data.messages.find(m => m.channel === 'email').status, 'Failed');
  assert.equal(data.messages.find(m => m.channel === 'email').sent, false);
});
test('finance uses successful payment records and keeps currencies separate', async () => {
  data.bills.push({ id: 'B1', amount: 100, status: 'Paid', currency: 'INR' }, { id: 'B2', amount: 200, status: 'Overdue', currency: 'USD' });
  data.payments.push({ billId: 'B1', status: 'Paid', amount: 100 }, { billId: 'B2', status: 'Failed', amount: 200 }, { billId: 'missing', status: 'Paid', amount: 999 });
  const result = await request('/financial-summary', null, 'GET');
  assert.deepEqual(result.body.totals, [{ currency: 'INR', billed: 100, outstanding: 0, collected: 100, overdue: 0 }, { currency: 'USD', billed: 200, outstanding: 200, collected: 0, overdue: 1 }]);
});
test('retention preview is read-only; apply requires confirmation and preserves financial history', async () => {
  data.hourlyReadings.push({ id: 'OLD', date: '2000-01-01' }, { id: 'NEW', date: '9999-01-01' });
  data.auditLogs.push({ id: 'AOLD', timestamp: '2000-01-01T00:00:00Z' });
  data.bills.push({ id: 'BOLD', generatedDate: '2000-01-01' });
  const before = structuredClone(data);
  const preview = await request('/retention/preview', {}, 'POST');
  assert.equal(preview.body.counts.hourlyReadings, 1); assert.deepEqual(data, before);
  assert.equal((await request('/retention/apply', {}, 'POST')).status, 400);
  assert.equal((await request('/retention/apply', { confirm: 'DELETE_OLD_RECORDS' }, 'POST')).status, 200);
  assert.deepEqual(data.hourlyReadings, [{ id: 'NEW', date: '9999-01-01' }]); assert.deepEqual(data.bills, before.bills);
  assert.ok(data.auditLogs.some(a => a.action === 'Retention completed'));
});
test('interrupted retention preserves its audit trail and reports partial deletion', async () => {
  data.hourlyReadings.push({ id: 'R1', date: '2000-01-01' }, { id: 'R2', date: '2000-01-01' }); failDelete = 'R2';
  const response = await request('/retention/apply', { confirm: 'DELETE_OLD_RECORDS' }, 'POST');
  assert.equal(response.status, 503); assert.match(response.body.message, /partially/);
  assert.deepEqual(data.hourlyReadings.map(r => r.id), ['R2']);
  assert.ok(data.auditLogs.some(a => a.action === 'Retention started'));
  assert.ok(data.auditLogs.some(a => a.action === 'Retention interrupted' && a.result === 'Failed'));
});
test('acknowledged critical alerts remain in enterprise zone totals until resolved', async () => {
  data.alerts.push(...['Open', 'Acknowledged', 'Resolved'].map((status, id) => ({ id, zoneId: 'Z1', severity: 'Critical', status })));
  const response = await request('/zones', null, 'GET'); assert.equal(response.body[0].criticalAlertCount, 2);
});
test('activity endpoint records server actor/time and rejects unsupported events', async () => {
  const send = (action, id = 'C1') => fetch(base.replace('/enterprise', '/activity'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User-Id': id }, body: JSON.stringify({ action, resourceType: 'Session', resourceId: id, actorName: 'Spoofed' }) });
  assert.equal((await send('Login')).status, 201); assert.equal(data.auditLogs[0].actorName, 'Customer One'); assert.ok(data.auditLogs[0].timestamp);
  assert.equal((await send('Delete database')).status, 400); data.users[1].status = 'Inactive'; assert.equal((await send('Logout')).status, 403);
});
test('enterprise mutations reject customers and deactivated administrators', async () => {
  assert.equal((await request('/zones/Z1', { status: 'Inactive' }, 'PATCH', 'C1')).status, 403);
  data.users[0].status = 'Inactive';
  assert.equal((await request('/zones/Z1', { status: 'Inactive' })).status, 403);
  assert.equal(data.zones[0].status, 'Active');
});
test('creating a zone creates an assigned admin, captured credential email, notification and audit entries', async () => {
  const result = await request('/zones', newZone, 'POST');
  assert.equal(result.status, 200);
  const admin = data.users.find(u => u.id === result.body.adminId);
  assert.equal(admin.zoneId, result.body.id); assert.equal(admin.role, 'ZoneAdmin');
  assert.ok(admin.createdAt); assert.ok(admin.password.length >= 8);
  assert.equal(emails.length, 1); assert.equal(emails[0].to, newZone.adminEmail);
  assert.ok(emails[0].html.includes(admin.password));
  assert.equal(data.auditLogs.length, 2); assert.equal(data.notifications[0].userId, 'EA1');
  assert.ok(!JSON.stringify(result.body).includes(admin.password));
});
test('duplicate emails are rejected case-insensitively without partial records', async () => {
  const result = await request('/zones', { ...newZone, adminEmail: 'CUSTOMER@example.test' }, 'POST');
  assert.equal(result.status, 409); assert.equal(data.users.length, 2); assert.equal(data.zones.length, 1); assert.equal(emails.length, 0);
});
test('SMTP failure rolls back zone, user, audit and notification records', async () => {
  const original = structuredClone(data); failEmail = true;
  assert.equal((await request('/zones', newZone, 'POST')).status, 502);
  assert.equal(data.auditLogs.length, 1); assert.equal(data.auditLogs[0].result, 'Failed');
  assert.deepEqual({ ...data, auditLogs: [] }, original);
});
test('zone deactivation affects meters and reactivation does not silently activate them', async () => {
  assert.equal((await request('/zones/Z1', { status: 'Inactive' })).status, 200);
  assert.equal(data.meters[0].status, 'Inactive');
  assert.equal((await request('/meters/M1', { status: 'Active' })).status, 400);
  await request('/zones/Z1', { status: 'Active' });
  assert.equal(data.meters[0].status, 'Inactive');
  assert.equal((await request('/meters/M1', { status: 'Active' })).status, 200);
});
test('audit failure rolls back a status change and its meter changes', async () => {
  const original = structuredClone(data); failAudit = true;
  assert.equal((await request('/zones/Z1', { status: 'Inactive' })).status, 502);
  assert.deepEqual(data, original);
});
test('user editing keeps meter names current and creates status history', async () => {
  assert.equal((await request('/users/C1', { name: 'Changed Owner', email: 'changed@example.test', phone: '9876543210' })).status, 200);
  assert.equal(data.meters[0].ownerName, 'Changed Owner');
  await request('/users/C1', { status: 'Inactive' });
  assert.ok(data.users[1].deactivatedAt);
  await request('/users/C1', { status: 'Active' });
  assert.equal(data.users[1].deactivatedAt, null);
  assert.equal(data.users[1].statusHistory.at(-1).status, 'Active');
  assert.equal(data.auditLogs.length, 3);
  assert.equal((await request('/users/EA1', { status: 'Inactive' })).status, 400);
});
test('conflicting meter ownership and invalid installation dates are rejected', async () => {
  data.meters[0].ownerId = 'other';
  assert.equal((await request('/meters/M1', { status: 'Inactive' })).status, 400);
  data.meters[0].ownerId = 'C1';
  assert.equal((await request('/meters/M1', { meterNumber: 'NEW', address: 'New street', tariffCategory: 'Residential', installedDate: '2026-02-30' })).status, 400);
});
test('settings validate ranges and persist values with an audit entry', async () => {
  const settings = { dataRetentionMonths: 24, auditRetentionMonths: 12, autoLogoutMinutes: 30, timezone: 'Asia/Kolkata', language: 'en-IN', currency: 'INR', emailNotifications: true, smsNotifications: false };
  assert.equal((await request('/settings', { ...settings, autoLogoutMinutes: 0 })).status, 400);
  assert.equal((await request('/settings', settings)).status, 200);
  assert.equal(data.settings[0].dataRetentionMonths, 24); assert.equal(data.auditLogs.filter(a => a.result === 'Success').length, 1); assert.equal(data.auditLogs.filter(a => a.result === 'Failed').length, 1);
});
test('password changes verify the current password and never log password values', async () => {
  assert.equal((await request('/password', { currentPassword: 'wrong', newPassword: 'NewPassword2' })).status, 400);
  assert.equal((await request('/password', { currentPassword: 'OldPassword1', newPassword: 'NewPassword2' })).status, 200);
  assert.equal(data.users[0].password, 'NewPassword2');
  assert.ok(!JSON.stringify(data.auditLogs).includes('NewPassword2'));
});
test('zone table filters and sorts on the API using live meter counts', async () => {
  data.zones.push({ id: 'Z2', name: 'South', status: 'Inactive' });
  const result = await request('/zone-page?_page=1&_per_page=1&_sort=-meterCount&status=Active', null, 'GET');
  assert.equal(result.status, 200); assert.equal(result.body.items, 1); assert.equal(result.body.data[0].meterCount, 1);
  assert.equal(result.body.data[0].activeUserCount, 1);
});
