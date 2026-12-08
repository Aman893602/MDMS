import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { before, after, beforeEach, test, mock } from 'node:test';
import express from 'express';

let data, emails, failEmail, failAudit, apiServer, dbServer, base;
mock.module('../services/emailService.js', { namedExports: { sendEmail: async message => { if (failEmail) throw new Error('Test email failure'); emails.push(message); } } });
before(async () => {
  const database = express(); database.use(express.json());
  database.get('/:collection', (req, res) => {
    let rows = data[req.params.collection] || [];
    for (const [filter, value] of Object.entries(req.query)) {
      const [field, op] = filter.split(':');
      rows = rows.filter(r => op === 'gte' ? r[field] >= value : op === 'lte' ? r[field] <= value : String(r[field]) === value);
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
  database.delete('/:collection/:id', (req, res) => { data[req.params.collection] = data[req.params.collection].filter(r => r.id !== req.params.id); res.json({}); });
  dbServer = database.listen(0, '127.0.0.1'); await once(dbServer, 'listening');
  process.env.DB_URL = `http://127.0.0.1:${dbServer.address().port}`;
  const { default: routes } = await import('../routes/enterpriseRoutes.js');
  const app = express(); app.use(express.json()); app.use('/api/enterprise', routes);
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
    alerts: [], auditLogs: [], notifications: [], hourlyReadings: [], settings: [{ id: 'ES-001' }],
  };
  emails = []; failEmail = false; failAudit = false;
});
after(async () => { for (const server of [apiServer, dbServer]) if (server) await new Promise(resolve => server.close(resolve)); });
async function request(path, body, method = 'PATCH', actor = 'EA1') {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-User-Id': actor }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json() };
}
const newZone = { name: 'Central', location: 'Udupi', pincode: '576101', description: 'Central service area', latitude: 13.34, longitude: 74.75, adminName: 'New Admin', adminEmail: 'new@example.test', adminPhone: '9876543210' };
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
  assert.deepEqual(data, original);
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
  assert.equal(data.settings[0].dataRetentionMonths, 24); assert.equal(data.auditLogs.length, 1);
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
