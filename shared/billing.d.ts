export interface Tariff { readonly firstLimit: number; readonly secondLimit: number; readonly firstRate: number; readonly secondRate: number; readonly thirdRate: number; readonly fixedCharge: number; readonly taxRate: number; readonly lateFee: number; readonly dueDay: number }
export const TARIFF: Readonly<Tariff>;
export function calculateBill(units: number, tariff?: Tariff): { units: number; energyCharge: number; fixedCharge: number; tax: number; total: number };
export function money(value: number): number;
export function monthRange(month: string): { from: string; to: string; dueDate: string };
export function dailyCharges(readings: { date: string; units: number; reading?: number }[], month: string): { breakdown: ReturnType<typeof calculateBill>; rows: { date: string; units: number; reading: number | null; cost: number }[] };
