import express from 'express';
import { db, path, fail } from '../services/dataStore.js';
import { writeAudit } from '../services/auditService.js';
const router = express.Router();
router.post('/', async (req, res) => {
  const id = req.get('X-User-Id');
  if (!id) fail('Sign in to record activity.', 401);
  const actor = await db(path('users', id));
  if (actor.status !== 'Active') fail('Account inactive.', 403);
  const { action, resourceType, resourceId, details = '', result = 'Success' } = req.body;
  if (!['Login', 'Logout', 'Session expired', 'Export', 'Import', 'Payment', 'Alert status changed'].includes(action)) fail('Unsupported activity.');
  if (![resourceType, resourceId, details].every(v => typeof v === 'string' && v.length <= 500) || !['Success', 'Failed'].includes(result)) fail('Invalid audit event.');
  const entry = await writeAudit(actor, action, resourceType, resourceId, details, result);
  res.status(201).json({ id: entry.id });
});
router.use((error, req, res, next) => { if (res.headersSent) return next(error); res.status(error.status || 503).json({ message: error.status ? error.message : 'Activity could not be recorded.' }); });
export default router;
