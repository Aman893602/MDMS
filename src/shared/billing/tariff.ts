// MDMS Phase 3 - official electricity tariff and the single, reusable bill
// calculation. Pure functions only: no API calls, no React.
//
// Official tariff
//   First 100 units      Rs 3.50 / unit
//   Next 100 units       Rs 4.80 / unit
//   Above 200 units      Rs 6.00 / unit
//   Fixed charge         Rs 50
//   Electricity tax      5% of (energy charge + fixed charge)
//   Due date             12th of the following month
//   Late fee             flat Rs 25 after the due date
//
// The official tariff applies to bills from OFFICIAL_TARIFF_EFFECTIVE_MONTH
// onward. Earlier (legacy) bills keep their stored amounts.

export interface TariffSlab {
  /** Upper bound of cumulative units for this slab; null = no upper bound. */
  upTo: number | null;
  rate: number;
}

export interface Tariff {
  slabs: TariffSlab[];
  fixedCharge: number;
  taxRate: number;
  lateFee: number;
  dueDayOfFollowingMonth: number;
}

export const OFFICIAL_TARIFF: Tariff = {
  slabs: [
    { upTo: 100, rate: 3.5 },
    { upTo: 200, rate: 4.8 },
    { upTo: null, rate: 6 },
  ],
  fixedCharge: 50,
  taxRate: 0.05,
  lateFee: 25,
  dueDayOfFollowingMonth: 12,
};

/** First billing month (YYYY-MM) calculated with the official Phase 3 tariff. */
export const OFFICIAL_TARIFF_EFFECTIVE_MONTH = "2026-12";

export interface SlabCharge {
  from: number;
  to: number | null;
  units: number;
  rate: number;
  amount: number;
}

export interface BillCalculation {
  units: number;
  slabs: SlabCharge[];
  energyCharge: number;
  fixedCharge: number;
  tax: number;
  /** Energy charge + fixed charge + tax. */
  totalBeforeLateFee: number;
  /** Late fee actually applied (0 when not applicable). */
  lateFee: number;
  /** Final total, rounded to two decimal places. */
  total: number;
}

export interface CalculateBillOptions {
  /** True when the bill is unpaid after its due date. */
  lateFeeApplicable?: boolean;
}

export const roundCurrency = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const assertValidUnits = (units: number) => {
  if (!Number.isFinite(units) || units < 0) {
    throw new RangeError("Units must be a finite number of 0 or more.");
  }
};

// Unrounded energy charge for cumulative units, used for marginal daily costs.
const rawEnergyCharge = (units: number, tariff: Tariff): number => {
  let previousLimit = 0;
  let total = 0;

  for (const slab of tariff.slabs) {
    const limit = slab.upTo ?? Infinity;
    const slabUnits = Math.max(0, Math.min(units, limit) - previousLimit);
    total += slabUnits * slab.rate;
    previousLimit = limit;
    if (units <= limit) break;
  }

  return total;
};

export function calculateBill(
  units: number,
  tariff: Tariff = OFFICIAL_TARIFF,
  options: CalculateBillOptions = {}
): BillCalculation {
  assertValidUnits(units);

  const slabs: SlabCharge[] = [];
  let previousLimit = 0;

  for (const slab of tariff.slabs) {
    const limit = slab.upTo ?? Infinity;
    const slabUnits = Math.max(0, Math.min(units, limit) - previousLimit);

    slabs.push({
      from: previousLimit,
      to: slab.upTo,
      units: slabUnits,
      rate: slab.rate,
      amount: roundCurrency(slabUnits * slab.rate),
    });

    previousLimit = limit;
  }

  // Each component is rounded before it is added, so the displayed
  // components always add up exactly to the displayed total.
  const energyCharge = roundCurrency(rawEnergyCharge(units, tariff));
  const fixedCharge = roundCurrency(tariff.fixedCharge);
  const tax = roundCurrency((energyCharge + fixedCharge) * tariff.taxRate);
  const totalBeforeLateFee = roundCurrency(energyCharge + fixedCharge + tax);
  const lateFee = options.lateFeeApplicable ? roundCurrency(tariff.lateFee) : 0;

  return {
    units,
    slabs,
    energyCharge,
    fixedCharge,
    tax,
    totalBeforeLateFee,
    lateFee,
    total: roundCurrency(totalBeforeLateFee + lateFee),
  };
}

/** Due date (YYYY-MM-DD) for a billing month (YYYY-MM). */
export function dueDateFor(
  monthKey: string,
  tariff: Tariff = OFFICIAL_TARIFF
): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) throw new RangeError("Billing month must use the YYYY-MM format.");

  const year = Number(match[1]);
  const month = Number(match[2]);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;

  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(
    tariff.dueDayOfFollowingMonth
  ).padStart(2, "0")}`;
}

const localDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;

/** The late fee applies to an unpaid bill from the day after its due date. */
export function isLateFeeApplicable(
  status: string,
  dueDate: string,
  today: Date = new Date()
): boolean {
  return status.toLowerCase() !== "paid" && localDateKey(today) > dueDate.slice(0, 10);
}

export function usesOfficialTariff(monthKey: string | undefined | null): boolean {
  return Boolean(monthKey) && String(monthKey) >= OFFICIAL_TARIFF_EFFECTIVE_MONTH;
}

/**
 * Energy cost of each day under the slab tariff. Each day is charged at the
 * marginal slab rate of its cumulative units, and the rounded day costs are
 * adjusted on the last day so they add up exactly to the bill's energy charge.
 */
export function dailyEnergyCosts(
  dailyUnits: number[],
  tariff: Tariff = OFFICIAL_TARIFF
): number[] {
  dailyUnits.forEach(assertValidUnits);
  if (dailyUnits.length === 0) return [];

  let cumulative = 0;
  const costs = dailyUnits.map((units) => {
    const before = rawEnergyCharge(cumulative, tariff);
    cumulative += units;
    return roundCurrency(rawEnergyCharge(cumulative, tariff) - before);
  });

  const target = calculateBill(cumulative, tariff).energyCharge;
  const difference = roundCurrency(target - costs.reduce((sum, cost) => sum + cost, 0));
  costs[costs.length - 1] = roundCurrency(costs[costs.length - 1] + difference);

  return costs;
}
