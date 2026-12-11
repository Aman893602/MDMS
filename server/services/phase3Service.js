import { list, db, path, fail } from './dataStore.js';
import { transact, writeAudit, serialized } from './auditService.js';
import { dailyCharges, monthRange, money, TARIFF } from '../../shared/billing.js';
import { sendEmail } from './emailService.js';

export const systemActor = { id: 'SYSTEM', name: 'Scheduled jobs', role: 'System' };
export const todayInZone = (zone = 'Asia/Kolkata', now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export function previousMonth(today) { const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); }
export const settings = () => db('/settings/ES-001');

async function notify(tx, user, eventKey, title, message, policy) {
  const preferences = (await list('notificationPreferences', { userId: user.id }))[0];
  await tx.add('notifications', { userId: user.id, eventKey, title, message, type: 'BillReminder', status: 'Unread', isRead: false, createdAt: new Date().toISOString() });
  for (const channel of ['email', 'sms']) {
    const enabled = Boolean(preferences?.[`${channel}Enabled`] ?? policy[`${channel}Notifications`]);
    await tx.add('messages', { userId: user.id, eventKey, channel, title, content: message, recipient: channel === 'email' ? user.email : user.phone,
      status: enabled ? 'Queued' : 'Disabled', sent: false, createdAt: new Date().toISOString() });
  }
}

// A saved outbox means a failed SMTP request does not lose or regenerate the bill.
export async function deliverMessages() {
  const queued = await list('messages', { status: 'Queued' });
  for (const message of queued) {
    const user = await db(path('users', message.userId));
    const policy = await settings();
    const pref = (await list('notificationPreferences', { userId: user.id }))[0];
    if (!(pref?.[`${message.channel}Enabled`] ?? policy[`${message.channel}Notifications`])) { await db(path('messages', message.id), 'PATCH', { status: 'Disabled', sent: false }); continue; }
    try {
      if (message.channel === 'email') await sendEmail({ to: user.email, subject: message.title, text: message.content });
      await db(path('messages', message.id), 'PATCH', { status: message.channel === 'sms' ? 'Simulated' : 'Sent', sent: true, sentAt: new Date().toISOString() });
    } catch {
      await db(path('messages', message.id), 'PATCH', { status: 'Failed', sent: false });
    }
  }
}

export async function generateBills(month, actor = systemActor, now = new Date()) {
  const policy = await settings();
  const today = todayInZone(policy.timezone, now);
  let range;
  try { range = monthRange(month); } catch (error) { fail(error.message); }
  if (month >= today.slice(0, 7)) fail('Choose a completed month so all readings are included.');
  return transact(actor, async tx => {
    const [meters, users, existing, readings] = await Promise.all([list('meters', { status: 'Active' }), list('users'), list('bills'), list('hourlyReadings', { 'date:gte': range.from, 'date:lte': range.to })]);
    let generated = 0, skipped = 0;
    for (const meter of meters) {
      const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      if (existing.some(b => b.meterId === meter.id && (b.monthKey === month || b.month === label))) { skipped++; continue; }
      const user = users.find(u => u.id === (meter.customerId || meter.userId || meter.ownerId));
      if (!user || user.role !== 'Customer') fail(`Meter ${meter.id} has no valid customer.`);
      const values = readings.filter(r => r.meterId === meter.id);
      const { breakdown, rows } = dailyCharges(values, month);
      const lateFee = today > range.dueDate ? TARIFF.lateFee : 0;
      const bill = await tx.add('bills', { userId: user.id, meterId: meter.id, zoneId: meter.zoneId, month: label, monthKey: month, billingKey: `${meter.id}:${month}`,
        billDate: range.to, generatedAt: now.toISOString(), generatedDate: today, dueDate: range.dueDate, status: lateFee ? 'Overdue' : 'Pending',
        units: breakdown.units, energyCharge: breakdown.energyCharge, fixedCharge: breakdown.fixedCharge, tax: breakdown.tax, baseAmount: breakdown.total, lateFee,
        amount: money(breakdown.total + lateFee), currency: policy.currency || 'INR', tariffCategory: meter.tariffCategory, tariff: TARIFF, readingCount: values.length, source: 'phase3' });
      // Wait for every write before any rollback. Concurrent day writes let the
      // JSON Server disk writer coalesce saves of the large demo database.
      const dailyWrites = await Promise.allSettled(rows.map((row, index) => tx.add('billDays', {
        ...row, cost: money(row.cost + (index === rows.length - 1 ? lateFee : 0)),
        lateFee: index === rows.length - 1 ? lateFee : 0, userId: user.id, meterId: meter.id, billId: bill.id,
      })));
      const failedDay = dailyWrites.find(result => result.status === 'rejected');
      if (failedDay) throw failedDay.reason;
      await notify(tx, user, `bill:${bill.id}`, 'New electricity bill', `Your ${label} bill is ${bill.amount.toFixed(2)} ${bill.currency}. Due date: ${bill.dueDate}.`, policy);
      await tx.audit('Bill generated', 'Bill', bill.id, `${meter.id}; ${month}; ${bill.units} units; ${bill.amount} ${bill.currency}.`);
      generated++;
    }
    await tx.audit('Bill generation completed', 'BillingMonth', month, `${generated} generated; ${skipped} existing bills skipped.`);
    return { month, generated, skipped };
  });
}

export async function updateDueBills(now = new Date()) {
  const policy = await settings(), today = todayInZone(policy.timezone, now);
  return transact(systemActor, async tx => {
    const [bills, users] = await Promise.all([list('bills'), list('users')]);
    for (const bill of bills.filter(b => b.status !== 'Paid' && b.dueDate < today)) {
      if (bill.status !== 'Overdue' || bill.lateFee !== TARIFF.lateFee) {
        const previousFee = Number(bill.lateFee || 0), base = bill.baseAmount ?? money(bill.amount - previousFee);
        await tx.patch('bills', bill.id, { status: 'Overdue', baseAmount: base, lateFee: TARIFF.lateFee, amount: money(base + TARIFF.lateFee) });
        const days = await list('billDays', { billId: bill.id });
        const last = days.sort((a, b) => a.date.localeCompare(b.date)).at(-1);
        if (last) await tx.patch('billDays', last.id, { cost: money(last.cost + TARIFF.lateFee - previousFee), lateFee: TARIFF.lateFee });
        await tx.audit('Bill overdue', 'Bill', bill.id, 'Applied the flat late fee once.');
      }
    }
    for (const bill of bills.filter(b => b.status !== 'Paid' && b.dueDate <= today)) {
      const key = `due:${bill.id}`;
      if ((await list('notifications', { eventKey: key })).length) continue;
      const user = users.find(u => u.id === bill.userId);
      if (user) await notify(tx, user, key, 'Electricity bill due', `Your ${bill.month} bill is due on ${bill.dueDate}. Please review your outstanding balance.`, policy);
    }
  });
}

export async function financialSummary() {
  const [bills, payments] = await Promise.all([list('bills'), list('payments')]);
  const successes = payments.filter(p => ['Paid', 'Success', 'Successful', 'Completed'].includes(p.status));
  const currencies = [...new Set(bills.map(b => b.currency || 'INR'))];
  return { currencies, totals: currencies.map(currency => {
    const matching = bills.filter(b => (b.currency || 'INR') === currency), ids = new Set(matching.map(b => b.id));
    return { currency, billed: money(matching.reduce((s, b) => s + Number(b.amount || 0), 0)), outstanding: money(matching.filter(b => b.status !== 'Paid').reduce((s, b) => s + Number(b.amount || 0), 0)), collected: money(successes.filter(p => ids.has(p.billId)).reduce((s, p) => s + Number(p.amount || 0), 0)), overdue: matching.filter(b => b.status === 'Overdue').length };
  }) };
}

export function cutoffDate(months, now = new Date()) {
  const date = new Date(now); const day = date.getUTCDate(); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() - months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate(); date.setUTCDate(Math.min(day, last)); return date.toISOString();
}
export async function retentionPlan(now = new Date()) {
  const policy = await settings();
  if (![policy.dataRetentionMonths, policy.auditRetentionMonths].every(n => Number.isInteger(n) && n >= 1 && n <= 120)) fail('Save valid retention settings first.');
  const dataCutoff = cutoffDate(policy.dataRetentionMonths, now), auditCutoff = cutoffDate(policy.auditRetentionMonths, now);
  const selected = [];
  for (const [collection, field, cutoff] of [['hourlyReadings', 'date', dataCutoff.slice(0, 10)], ['dailyData', 'date', dataCutoff.slice(0, 10)], ['notifications', 'createdAt', dataCutoff], ['messages', 'createdAt', dataCutoff], ['auditLogs', 'timestamp', auditCutoff]]) {
    const rows = (await list(collection, { [`${field}:lt`]: cutoff })).filter(row => row[field] && row[field] < cutoff);
    selected.push({ collection, ids: rows.map(row => row.id) });
  }
  return { dataCutoff, auditCutoff, selected, counts: Object.fromEntries(selected.map(x => [x.collection, x.ids.length])) };
}
export async function applyRetention(actor) {
  return serialized(async () => {
    const plan = await retentionPlan();
    await writeAudit(actor, 'Retention started', 'Policy', 'ES-001', JSON.stringify(plan.counts));
    // Deliberate cleanup: bills, billDays, payments, users, meters and zones are preserved.
    const counts = Object.fromEntries(plan.selected.map(x => [x.collection, 0]));
    try {
      for (const { collection, ids } of plan.selected) for (const id of ids) {
        await db(path(collection, id), 'DELETE'); counts[collection]++;
      }
      await writeAudit(actor, 'Retention completed', 'Policy', 'ES-001', JSON.stringify(counts));
    } catch {
      await writeAudit(actor, 'Retention interrupted', 'Policy', 'ES-001', JSON.stringify(counts), 'Failed').catch(() => {});
      fail('Cleanup stopped after partially removing old records. Preview again to see what remains; completed deletions cannot be undone.', 503);
    }
    return { counts, dataCutoff: plan.dataCutoff, auditCutoff: plan.auditCutoff };
  });
}
