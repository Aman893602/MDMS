// Bill charges shown to the End User.
//
// - Legacy bills (tariffType "legacy") were issued with the previous tariff.
//   They show their stored amount; the breakdown is unavailable (null), which
//   is displayed as N/A, never as Rs 0.
// - Official bills (tariffType "official") show the breakdown stored on the
//   bill. The flat late fee is added once the unpaid bill is past its due date.
//   An official bill without a stored breakdown is calculated with the shared
//   calculateBill().
// - Bills without tariffType are classified by billing month
//   (OFFICIAL_TARIFF_EFFECTIVE_MONTH).

import {
  OFFICIAL_TARIFF,
  calculateBill,
  isLateFeeApplicable,
  roundCurrency,
  usesOfficialTariff,
} from "../../../shared/billing/tariff";

import type { Bill } from "./billService";

export interface BillCharges {
  tariff: "official" | "legacy";
  units: number | null;
  energyCharge: number | null;
  fixedCharge: number | null;
  tax: number | null;
  lateFee: number | null;
  total: number;
}

export const LEGACY_TARIFF_NOTE =
  "Legacy bill generated using the previous tariff system. Detailed charge breakdown is unavailable.";

const finiteOrNull = (value: unknown): number | null =>
  value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value))
    ? Number(value)
    : null;

export const getTariffType = (bill: Bill): "official" | "legacy" =>
  bill.tariffType ?? (usesOfficialTariff(bill.monthKey) ? "official" : "legacy");

export function getBillCharges(bill: Bill, today: Date = new Date()): BillCharges {
  const units = finiteOrNull(bill.units);

  if (getTariffType(bill) === "legacy") {
    return {
      tariff: "legacy",
      units,
      energyCharge: null,
      fixedCharge: null,
      tax: null,
      lateFee: null,
      total: Number(bill.amount || 0),
    };
  }

  const lateFeeDue = isLateFeeApplicable(bill.status, bill.dueDate, today);
  const energyCharge = finiteOrNull(bill.energyCharge);
  const fixedCharge = finiteOrNull(bill.fixedCharge);
  const tax = finiteOrNull(bill.tax);

  // Stored breakdown
  if (energyCharge !== null && fixedCharge !== null && tax !== null) {
    const storedLateFee = finiteOrNull(bill.lateFee) ?? 0;
    const lateFee =
      storedLateFee > 0 ? storedLateFee : lateFeeDue ? OFFICIAL_TARIFF.lateFee : 0;

    return {
      tariff: "official",
      units,
      energyCharge,
      fixedCharge,
      tax,
      lateFee,
      total: roundCurrency(energyCharge + fixedCharge + tax + lateFee),
    };
  }

  // No stored breakdown: use the shared calculation
  if (units === null) {
    return {
      tariff: "official",
      units,
      energyCharge: null,
      fixedCharge: null,
      tax: null,
      lateFee: null,
      total: Number(bill.amount || 0),
    };
  }

  const calculation = calculateBill(units, OFFICIAL_TARIFF, {
    lateFeeApplicable: lateFeeDue,
  });

  return {
    tariff: "official",
    units,
    energyCharge: calculation.energyCharge,
    fixedCharge: calculation.fixedCharge,
    tax: calculation.tax,
    lateFee: calculation.lateFee,
    total: calculation.total,
  };
}

/** Currency for a charge; unavailable (null) charges are N/A, never Rs 0. */
export const formatCharge = (value: number | null): string =>
  value === null
    ? "N/A"
    : `₹${value.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
