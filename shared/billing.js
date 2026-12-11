// Official Phase 3 tariff. All amounts are in the configured billing currency.
export const TARIFF = Object.freeze({ firstLimit: 100, secondLimit: 200, firstRate: 3.5, secondRate: 4.8, thirdRate: 6, fixedCharge: 50, taxRate: 0.05, lateFee: 25, dueDay: 12 });
export const money = value => Math.round((value + Number.EPSILON) * 100) / 100;
export function calculateBill(units, tariff = TARIFF) {
  if (!Number.isFinite(units) || units < 0) throw new Error('Consumption must be a non-negative number.');
  const energy = Math.min(units, tariff.firstLimit) * tariff.firstRate
    + Math.max(0, Math.min(units, tariff.secondLimit) - tariff.firstLimit) * tariff.secondRate
    + Math.max(0, units - tariff.secondLimit) * tariff.thirdRate;
  const tax = (energy + tariff.fixedCharge) * tariff.taxRate;
  return { units, energyCharge: money(energy), fixedCharge: tariff.fixedCharge, tax: money(tax), total: money(energy + tariff.fixedCharge + tax) };
}
export function monthRange(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || Number(month.slice(0, 4)) < 2000) throw new Error('Choose a valid billing month.');
  const [year, number] = month.split('-').map(Number);
  const end = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
  return { from: `${month}-01`, to: end, dueDate: new Date(Date.UTC(year, number, TARIFF.dueDay)).toISOString().slice(0, 10) };
}
export function dailyCharges(readings, month) {
  const { from, to } = monthRange(month);
  const days = new Map();
  for (let time = Date.parse(from); time <= Date.parse(to); time += 86400000) days.set(new Date(time).toISOString().slice(0, 10), { units: 0, reading: null });
  for (const r of readings) {
    const day = days.get(r.date);
    if (!day) continue;
    if (!Number.isFinite(r.units) || r.units < 0) throw new Error('Invalid reading units. Correct the data before billing.');
    day.units += r.units;
    if (Number.isFinite(r.reading)) day.reading = Math.max(day.reading ?? 0, r.reading);
  }
  const totalUnits = [...days.values()].reduce((sum, day) => sum + day.units, 0);
  const breakdown = calculateBill(totalUnits);
  let cumulative = 0, allocated = 0, index = 0;
  const rows = [...days].map(([date, day]) => {
    cumulative += day.units; index++;
    // Difference of rounded cumulative totals allocates fixed charge/tax exactly.
    const energy = calculateBill(cumulative).energyCharge;
    const cumulativeCost = index === days.size ? breakdown.total : money((energy + TARIFF.fixedCharge * index / days.size) * (1 + TARIFF.taxRate));
    const cost = money(cumulativeCost - allocated); allocated = cumulativeCost;
    return { date, reading: day.reading, units: day.units, cost };
  });
  return { breakdown, rows };
}
