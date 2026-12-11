import { db, path } from './dataStore.js';
export function writeAudit(actor, action, resourceType, resourceId, details, result = 'Success') {
  return db('/auditLogs', 'POST', { actorId: actor.id, actorName: actor.name, actorRole: actor.role,
    action, resourceType, resourceId, details, result, timestamp: new Date().toISOString() });
}
let queue = Promise.resolve();
export function serialized(work) {
  const pending = queue.then(work);
  queue = pending.catch(() => {});
  return pending;
}
// Shared by enterprise requests and the scheduler. CLI jobs call the same API.
export function transact(actor, work) {
  return serialized(async () => {
    const undo = [];
    const tx = {
      async add(collection, value) { const created = await db(`/${collection}`, 'POST', value); undo.push(() => db(path(collection, created.id), 'DELETE')); return created; },
      async patch(collection, id, value) { const previous = await db(path(collection, id)); const updated = await db(path(collection, id), 'PATCH', value); undo.push(() => db(path(collection, id), 'PUT', previous)); return updated; },
      async audit(action, resourceType, resourceId, details) { return tx.add('auditLogs', { actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, resourceType, resourceId, details, timestamp: new Date().toISOString(), result: 'Success' }); },
    };
    try { return await work(tx); }
    catch (error) {
      let failed = false;
      for (const revert of undo.reverse()) { try { await revert(); } catch { failed = true; } }
      if (failed) throw Object.assign(new Error('Rollback could not finish. Check affected records before retrying.'), { status: 503 });
      throw error;
    }
  });
}
