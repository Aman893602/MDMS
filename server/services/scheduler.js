import { settings, todayInZone, previousMonth, generateBills, updateDueBills, deliverMessages } from './phase3Service.js';
export function startScheduler() {
  let busy = false, lastDay = '';
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const policy = await settings(), today = todayInZone(policy.timezone);
      if (today !== lastDay) {
        // On the first, generate the completed preceding month's bills. Idempotent on restart.
        if (today.endsWith('-01')) await generateBills(previousMonth(today));
        await updateDueBills();
        lastDay = today;
      }
      await deliverMessages();
    } catch (error) { process.stderr.write(`Scheduled jobs: ${error.message}\n`); }
    finally { busy = false; }
  }
  const timer = setInterval(() => void tick(), 60000); timer.unref();
  void tick();
  return () => clearInterval(timer);
}
