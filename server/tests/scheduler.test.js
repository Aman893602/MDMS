import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
let day = '2026-12-01', generated = [], overdue = 0, deliveries = 0;
mock.module('../services/phase3Service.js', { namedExports: {
  settings: async () => ({ timezone: 'Asia/Kolkata' }), todayInZone: () => day,
  previousMonth: () => '2026-11', generateBills: async month => { generated.push(month); },
  updateDueBills: async () => { overdue++; }, deliverMessages: async () => { deliveries++; },
} });
const { startScheduler } = await import('../services/scheduler.js');
test('scheduler generates the preceding month on the first and runs daily checks once per day', async () => {
  let tick; const handle = { unref() {} };
  const interval = mock.method(globalThis, 'setInterval', callback => { tick = callback; return handle; });
  const clear = mock.method(globalThis, 'clearInterval', value => assert.equal(value, handle));
  const settle = () => new Promise(resolve => setImmediate(resolve));
  try {
    const stop = startScheduler(); await settle();
    assert.deepEqual(generated, ['2026-11']); assert.equal(overdue, 1); assert.equal(deliveries, 1);
    tick(); await settle(); assert.equal(overdue, 1); assert.equal(deliveries, 2);
    day = '2026-12-02'; tick(); await settle(); assert.equal(overdue, 2); assert.deepEqual(generated, ['2026-11']);
    stop(); assert.equal(clear.mock.callCount(), 1);
  } finally { interval.mock.restore(); clear.mock.restore(); }
});
