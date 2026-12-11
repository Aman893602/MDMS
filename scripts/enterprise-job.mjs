import 'dotenv/config';
const [job, value, flag] = process.argv.slice(2);
if (!process.env.MDMS_ADMIN_ID) throw new Error('Set MDMS_ADMIN_ID to an active enterprise administrator ID.');
const base = process.env.VITE_AUTH_API_URL || `http://localhost:${process.env.AUTH_PORT || 4000}`;
const applying = job === 'retention' && (value === '--apply' || flag === '--apply');
if (!['billing', 'retention'].includes(job)) throw new Error('Use billing YYYY-MM or retention [--apply].');
const response = await fetch(`${base}/api/enterprise/${job === 'billing' ? 'billing/generate' : applying ? 'retention/apply' : 'retention/preview'}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User-Id': process.env.MDMS_ADMIN_ID },
  body: JSON.stringify(job === 'billing' ? { month: value } : applying ? { confirm: 'DELETE_OLD_RECORDS' } : {}),
});
const result = await response.json();
if (!response.ok) throw new Error(result.message || 'Job failed.');
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
