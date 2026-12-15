import { daysInMonth } from "./dates.ts";

/** "2026-12" helpers. */
export const monthOf = (iso: string) => iso.slice(0, 7);
export function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
export const monthStart = (ym: string) => `${ym}-01`;
export const monthEnd = (ym: string) => { const [y, m] = ym.split("-").map(Number); return `${ym}-${String(daysInMonth(y, m)).padStart(2, "0")}`; };
export const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

export interface BudgetDef { amountMinor: number; rollover: boolean; warnPercent: number; startMonth: string }
export type BudgetState = "ok" | "near" | "over";
export interface BudgetLine {
  budgetMinor: number; carriedInMinor: number; availableMinor: number; spentMinor: number; remainingMinor: number;
  percentUsed: number; state: BudgetState;
  /** A rough end-of-month spend if the month continues at the same pace. Only for the current month, from day 7. */
  paceMinor: number | null;
}
const MAX_LOOKBACK = 24;

/**
 * One category's budget for one month.
 * Rollover rule: unspent money carries forward in full; an overspend does not carry as a debt (the next month starts again from its own budget).
 * Spending is never negative here: a month with more refunds than purchases counts as zero spent.
 */
export function budgetLine(def: BudgetDef, spentByMonth: Map<string, number>, month: string, today: string): BudgetLine {
  let carry = 0;
  if (def.rollover) {
    const first = def.startMonth > shiftMonth(month, -MAX_LOOKBACK) ? def.startMonth : shiftMonth(month, -MAX_LOOKBACK);
    for (let m = first; m < month; m = shiftMonth(m, 1)) carry = Math.max(0, carry + def.amountMinor - Math.max(0, spentByMonth.get(m) ?? 0));
  }
  const spent = Math.max(0, spentByMonth.get(month) ?? 0);
  const available = def.amountMinor + carry;
  const pct = Math.round((spent / available) * 100);
  const state: BudgetState = spent > available ? "over" : pct >= def.warnPercent ? "near" : "ok";
  let pace: number | null = null;
  if (month === monthOf(today)) {
    const day = Number(today.slice(8));
    if (day >= 7) { const [y, m] = month.split("-").map(Number); pace = Math.round((spent / day) * daysInMonth(y, m)); }
  }
  return { budgetMinor: def.amountMinor, carriedInMinor: carry, availableMinor: available, spentMinor: spent, remainingMinor: available - spent, percentUsed: pct, state, paceMinor: pace };
}
