import express from 'express';
import { randomUUID, randomBytes } from 'node:crypto';
import { sendEmail } from '../services/emailService.js';
import { aggregateReadings, periodRange, userStatistics } from '../services/enterpriseAnalytics.js';
import { transact, writeAudit } from '../services/auditService.js';
import { generateBills, financialSummary, retentionPlan, applyRetention } from '../services/phase3Service.js';

const router = express.Router();
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const path = (collection, id) => `/${collection}/${encodeURIComponent(id)}`;
async function db(url, method = 'GET', body) {
  const response = await fetch(`${process.env.DB_URL || 'http://localhost:3000'}${url}`, {
    method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) fail(response.status === 404 ? 'Record not found.' : 'The database is unavailable. Please try again.', response.status === 404 ? 404 : 502);
  return response.status === 204 ? null : response.json();
}
const list = (collection, query = {}) => db(`/${collection}?${new URLSearchParams(query)}`);
const text = (body, key, min = 1) => {
  const value = String(body[key] ?? '').trim();
  if (value.length < min || value.length > 500) fail(`Please enter a valid ${key}.`);
  return value;
};
const email = body => { const value = text(body, 'email').toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) fail('Please enter a valid email address.'); return value; };
const phone = body => { const value = text(body, 'phone'); if (!/^\+?[\d\s-]{10,18}$/.test(value)) fail('Please enter a valid phone number.'); return value; };
const status = value => { if (!['Active', 'Inactive'].includes(value)) fail('Invalid status.'); return value; };
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const publicUser = ({ password, ...user }) => user;
async function uniqueEmail(value, id) {
  const users = await list('users');
  if (users.some(u => u.id !== id && u.email.toLowerCase() === value)) fail('This email address is already registered.', 409);
}

// Phase 2 JSON Server demo identity check; this is NOT a signed production session.
router.use(async (req, res, next) => {
  try {
    const id = req.get('X-User-Id');
    if (!id) fail('Please sign in.', 401);
    const actor = await db(path('users', id));
    if (actor.role !== 'EnterpriseAdmin' || actor.status !== 'Active') fail('An active enterprise administrator is required.', 403);
    req.actor = actor;
    next();
  } catch (error) { next(error); }
});

function mutation(handler) {
  return async (req, res, next) => {
    try { res.json(await transact(req.actor, tx => handler(req, tx))); }
    catch (error) {
      try { await writeAudit(req.actor, 'Enterprise change rejected', 'Request', req.params.id || req.path, 'Validation or saving failed. No password or form contents recorded.', 'Failed'); } catch { /* Original error still reaches the caller. */ }
      next(error);
    }
  };
}

async function enrichedZones() {
  const [zones, meters, users, alerts] = await Promise.all(['zones', 'meters', 'users', 'alerts'].map(c => list(c)));
  return zones.map(zone => ({ ...zone,
    adminName: users.find(u => u.id === zone.adminId)?.name ?? 'Unassigned',
    meterCount: meters.filter(m => m.zoneId === zone.id).length,
    activeMeterCount: zone.status === 'Active' ? meters.filter(m => m.zoneId === zone.id && m.status === 'Active').length : 0,
    customerCount: users.filter(u => u.zoneId === zone.id && u.role === 'Customer').length,
    activeUserCount: zone.status === 'Active' ? users.filter(u => u.zoneId === zone.id && u.status === 'Active').length : 0,
    criticalAlertCount: alerts.filter(a => a.zoneId === zone.id && a.status !== 'Resolved' && a.severity === 'Critical').length,
  }));
}
router.get('/financial-summary', async (req, res) => res.json(await financialSummary()));
router.post('/billing/generate', async (req, res, next) => {
  try { res.json(await generateBills(String(req.body.month || ''), req.actor)); }
  catch (error) {
    await writeAudit(req.actor, 'Bill generation failed', 'BillingMonth', String(req.body.month || '').slice(0, 7), 'Validation or saving failed; inspect the request result before retrying.', 'Failed').catch(() => {});
    next(error);
  }
});
router.post('/retention/preview', async (req, res) => { const plan = await retentionPlan(); res.json({ counts: plan.counts, dataCutoff: plan.dataCutoff, auditCutoff: plan.auditCutoff }); });
router.post('/retention/apply', async (req, res) => { if (req.body.confirm !== 'DELETE_OLD_RECORDS') fail('Confirm retention cleanup first.'); res.json(await applyRetention(req.actor)); });
router.get('/zones', async (req, res) => res.json(await enrichedZones()));
router.get('/zone-page', async (req, res) => {
  let zones = await enrichedZones();
  const search = String(req.query['name:contains'] || '').toLowerCase();
  zones = zones.filter(z => z.name.toLowerCase().includes(search) && (!req.query.status || z.status === req.query.status));
  const sort = String(req.query._sort || 'name'), field = sort.replace(/^-/, '');
  if (!['name', 'id', 'meterCount', 'status'].includes(field)) fail('Invalid sort field.');
  zones.sort((a, b) => (typeof a[field] === 'number' ? a[field] - b[field] : String(a[field]).localeCompare(String(b[field]))) * (sort.startsWith('-') ? -1 : 1));
  const page = Math.max(1, Number(req.query._page) || 1), size = Math.min(100, Math.max(1, Number(req.query._per_page) || 8));
  const pages = Math.max(1, Math.ceil(zones.length / size));
  res.json({ data: zones.slice((page - 1) * size, page * size), items: zones.length, pages, first: 1, last: pages, next: page < pages ? page + 1 : null, prev: page > 1 ? page - 1 : null });
});
router.get('/user-statistics', async (req, res) => res.json(userStatistics(await list('users'))));
router.get('/analytics', async (req, res) => {
  const period = req.query.period || 'month', date = req.query.date || new Date().toISOString().slice(0, 10);
  let range;
  try { range = periodRange(period, date); } catch (error) { fail(error.message); }
  const [readings, meters, zones] = await Promise.all([
    list('hourlyReadings', { 'date:gte': range.from, 'date:lte': range.to }), list('meters'), list('zones'),
  ]);
  res.json(aggregateReadings(readings, meters, zones, period, date));
});

function zoneFields(body) {
  const value = { name: text(body, 'name', 2), location: text(body, 'location', 2), pincode: text(body, 'pincode'), description: text(body, 'description', 5) };
  if (!/^[1-9]\d{5}$/.test(value.pincode)) fail('Enter a valid six-digit pincode.');
  for (const [key, limit] of [['latitude', 90], ['longitude', 180]]) {
    if (body[key] === '' || body[key] == null || !Number.isFinite(Number(body[key])) || Math.abs(Number(body[key])) > limit) fail(`Enter a valid ${key}.`);
    value[key] = Number(body[key]);
  }
  return value;
}
router.post('/zones', mutation(async (req, tx) => {
  const zone = zoneFields(req.body);
  const admin = { name: text(req.body, 'adminName', 2), email: email({ email: req.body.adminEmail }), phone: phone({ phone: req.body.adminPhone }) };
  await uniqueEmail(admin.email);
  const now = new Date().toISOString();
  const password = `Mdms!${randomBytes(9).toString('base64url')}7`;
  // JSON Server generates IDs on POST; always use the returned ID for relations.
  const createdZone = await tx.add('zones', { ...zone, adminId: null, adminName: admin.name, status: 'Active', meterCount: 0, customerCount: 0, activeMeterCount: 0 });
  const createdAdmin = await tx.add('users', { ...admin, password, role: 'ZoneAdmin', zoneId: createdZone.id, zoneName: zone.name, status: 'Active', createdAt: now, deactivatedAt: null, statusHistory: [{ at: now, status: 'Active' }] });
  const result = await tx.patch('zones', createdZone.id, { adminId: createdAdmin.id });
  await tx.audit('User created', 'User', createdAdmin.id, `Zone administrator created for ${zone.name}.`);
  await tx.audit('Zone created', 'Zone', createdZone.id, zone.name);
  await tx.add('notifications', { id: `N-${randomUUID()}`, userId: req.actor.id, type: 'MeterAlert', title: 'Zone created', message: `${zone.name} and its administrator are ready.`, isRead: false, status: 'Unread', createdAt: now });
  try {
    await sendEmail({ to: admin.email, subject: 'Your MDMS zone administrator account', html: `<h2>Welcome ${escape(admin.name)}</h2><p>Your zone: ${escape(zone.name)}</p><p>Email: ${escape(admin.email)}</p><p>Temporary password: ${escape(password)}</p><p>Sign in at ${escape(process.env.FRONTEND_URL || 'http://localhost:5173')}/login and change your password in Profile & Settings.</p>` });
  } catch { fail('Credentials email could not be sent. The new zone and administrator were not saved. Check SMTP and retry.', 502); }
  return result;
}));
router.patch('/zones/:id', mutation(async (req, tx) => {
  const existing = await db(path('zones', req.params.id));
  const change = req.body.status !== undefined ? { status: status(req.body.status) } : zoneFields(req.body);
  const [meters, users, alerts] = await Promise.all(['meters', 'users', 'alerts'].map(c => list(c, { zoneId: existing.id })));
  if (change.status === 'Inactive') {
    for (const meter of meters.filter(m => m.status === 'Active')) {
      await tx.patch('meters', meter.id, { status: 'Inactive' });
      await tx.audit('Meter deactivated', 'Meter', meter.id, `Zone ${existing.name} deactivated.`);
    }
  }
  if (change.name && change.name !== existing.name) {
    for (const [collection, records] of [['meters', meters], ['users', users], ['alerts', alerts]])
      for (const record of records) await tx.patch(collection, record.id, { zoneName: change.name });
  }
  const result = await tx.patch('zones', existing.id, change);
  await tx.audit(change.status ? `Zone ${change.status === 'Active' ? 'activated' : 'deactivated'}` : 'Zone edited', 'Zone', existing.id, change.name ?? existing.name);
  return result;
}));
router.patch('/users/:id', mutation(async (req, tx) => {
  const user = await db(path('users', req.params.id));
  let change;
  if (req.body.status !== undefined) {
    const nextStatus = status(req.body.status);
    if (user.id === req.actor.id && nextStatus === 'Inactive') fail('You cannot deactivate your own account.');
    const now = new Date().toISOString();
    change = { status: nextStatus, deactivatedAt: nextStatus === 'Inactive' ? now : null,
      statusHistory: [...(user.statusHistory ?? [{ at: user.createdAt || now, status: user.status }]), { at: now, status: nextStatus }] };
  } else {
    change = { name: text(req.body, 'name', 2), email: email(req.body), phone: phone(req.body) };
    await uniqueEmail(change.email, user.id);
  }
  const updated = await tx.patch('users', user.id, change);
  if (change.name && change.name !== user.name) {
    const meters = await list('meters');
    for (const meter of meters.filter(m => (m.customerId || m.userId || m.ownerId) === user.id)) await tx.patch('meters', meter.id, { ownerName: change.name });
    for (const zone of (await list('zones')).filter(z => z.adminId === user.id)) await tx.patch('zones', zone.id, { adminName: change.name });
  }
  await tx.audit(change.status ? `User ${change.status === 'Active' ? 'activated' : 'deactivated'}` : 'User edited', 'User', user.id, `Updated ${updated.name}.`);
  return publicUser(updated);
}));
router.patch('/meters/:id', mutation(async (req, tx) => {
  const meter = await db(path('meters', req.params.id));
  const ownerId = meter.customerId || meter.userId || meter.ownerId;
  if (!ownerId || [meter.customerId, meter.userId, meter.ownerId].filter(Boolean).some(id => id !== ownerId)) fail('This meter has conflicting owner assignments. Correct the source data first.');
  const [owner, zone] = await Promise.all([db(path('users', ownerId)), db(path('zones', meter.zoneId))]);
  if (owner.role !== 'Customer' || owner.zoneId !== zone.id) fail('The meter owner must be a customer in its assigned zone.');
  let change;
  if (req.body.status !== undefined) {
    change = { status: status(req.body.status) };
    if (change.status === 'Active' && (zone.status !== 'Active' || owner.status !== 'Active')) fail('Activate the zone and customer before activating this meter.');
  } else {
    change = { meterNumber: text(req.body, 'meterNumber'), address: text(req.body, 'address', 2), tariffCategory: text(req.body, 'tariffCategory'), installedDate: text(req.body, 'installedDate') };
    if (!['Residential', 'Commercial', 'Industrial', 'Domestic'].includes(change.tariffCategory)) fail('Invalid tariff category.');
    try { periodRange('day', change.installedDate); } catch { fail('Enter a valid installation date.'); }
    if (change.installedDate > new Date().toISOString().slice(0, 10)) fail('Installation date cannot be in the future.');
    if ((await list('meters')).some(m => m.id !== meter.id && m.meterNumber.toLowerCase() === change.meterNumber.toLowerCase())) fail('This meter number is already in use.', 409);
  }
  const result = await tx.patch('meters', meter.id, { ...change, userId: ownerId, customerId: ownerId, ownerId });
  await tx.audit(change.status ? `Meter ${change.status === 'Active' ? 'activated' : 'deactivated'}` : 'Meter edited', 'Meter', meter.id, meter.meterNumber);
  return result;
}));
router.patch('/settings', mutation(async (req, tx) => {
  const values = {};
  for (const [key, min, max] of [['dataRetentionMonths', 1, 120], ['autoLogoutMinutes', 5, 240], ['auditRetentionMonths', 1, 120]]) {
    const value = Number(req.body[key]);
    if (!Number.isInteger(value) || value < min || value > max) fail(`${key} must be between ${min} and ${max}.`);
    values[key] = value;
  }
  for (const [key, allowed] of [['timezone', ['Asia/Kolkata', 'UTC']], ['language', ['en-IN', 'hi-IN', 'kn-IN']], ['currency', ['INR', 'USD']]]) {
    if (!allowed.includes(req.body[key])) fail(`Invalid ${key}.`);
    values[key] = req.body[key];
  }
  for (const key of ['emailNotifications', 'smsNotifications']) { if (typeof req.body[key] !== 'boolean') fail(`Invalid ${key}.`); values[key] = req.body[key]; }
  const result = await tx.patch('settings', 'ES-001', values);
  await tx.audit('Settings edited', 'Settings', 'ES-001', 'Enterprise policies and defaults saved.');
  return result;
}));
router.patch('/password', mutation(async (req, tx) => {
  const { currentPassword, newPassword } = req.body;
  const actor = await db(path('users', req.actor.id));
  if (actor.password !== currentPassword) fail('Current password is incorrect.');
  if (typeof newPassword !== 'string' || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(newPassword)) fail('Use at least 8 characters including uppercase, lowercase and a number.');
  if (newPassword === currentPassword) fail('Choose a different password.');
  await tx.patch('users', actor.id, { password: newPassword });
  await tx.audit('User password changed', 'User', actor.id, 'Password changed from profile settings.');
  return { message: 'Password updated.' };
}));
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.status(error.status || 500).json({ message: error.status ? error.message : 'Unable to complete the request. Check that the database server is running.' });
});
export default router;
