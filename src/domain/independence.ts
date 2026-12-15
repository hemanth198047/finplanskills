// Financial-independence scenarios. These are arithmetic on assumptions, not forecasts.
// Everything is in today's money: returns are *real* (after inflation) and saving is assumed to keep pace with inflation.
// The result is always a range across scenarios, never a single date.

export const MAX_MONTHS = 80 * 12;

export interface Assumptions { annualSpendMinor: number; currentMinor: number; monthlySavingMinor: number; returnLowBp: number; returnHighBp: number; withdrawalLowBp: number; withdrawalHighBp: number }
export interface Scenario { name: "cautious" | "middle" | "optimistic"; realReturnBp: number; withdrawalBp: number; targetMinor: number; months: number | null }
export interface Result { scenarios: Scenario[]; grid: { returnBp: number; cells: { withdrawalBp: number; targetMinor: number; months: number | null }[] }[]; range: { fromMonths: number | null; toMonths: number | null; unreachable: boolean } }

/** The pot that would cover a year of spending at the given withdrawal rate (basis points). */
export function fiTarget(annualSpendMinor: number, withdrawalBp: number): number {
  return Math.ceil((annualSpendMinor * 10000) / withdrawalBp);
}

/** Whole months until the pot reaches the target, or null if not within 80 years. Monthly compounding of a real return. */
export function monthsToTarget(currentMinor: number, monthlyMinor: number, targetMinor: number, realReturnBp: number): number | null {
  if (currentMinor >= targetMinor) return 0;
  const r = Math.pow(1 + realReturnBp / 10000, 1 / 12) - 1;
  let bal = currentMinor;
  for (let m = 1; m <= MAX_MONTHS; m++) {
    bal = Math.round(bal * (1 + r)) + monthlyMinor;
    if (bal >= targetMinor) return m;
  }
  return null;
}

export function validate(a: Assumptions): string | null {
  if (!(a.annualSpendMinor > 0)) return "Enter your yearly spending, more than zero.";
  if (a.currentMinor < 0) return "Money invested or saved cannot be negative.";
  if (a.monthlySavingMinor < 0) return "Monthly saving cannot be negative.";
  if (a.returnLowBp < -500 || a.returnHighBp > 2000 || a.returnLowBp > a.returnHighBp) return "Enter a real return range between -5% and 20%, lowest first.";
  if (a.withdrawalLowBp < 100 || a.withdrawalHighBp > 1000 || a.withdrawalLowBp > a.withdrawalHighBp) return "Enter a withdrawal rate range between 1% and 10%, lowest first.";
  return null;
}

export function scenarios(a: Assumptions): Result {
  const midRet = Math.round((a.returnLowBp + a.returnHighBp) / 2), midWr = Math.round((a.withdrawalLowBp + a.withdrawalHighBp) / 2);
  const make = (name: Scenario["name"], ret: number, wr: number): Scenario => {
    const target = fiTarget(a.annualSpendMinor, wr);
    return { name, realReturnBp: ret, withdrawalBp: wr, targetMinor: target, months: monthsToTarget(a.currentMinor, a.monthlySavingMinor, target, ret) };
  };
  const cautious = make("cautious", a.returnLowBp, a.withdrawalLowBp), middle = make("middle", midRet, midWr), optimistic = make("optimistic", a.returnHighBp, a.withdrawalHighBp);
  const rets = [a.returnLowBp, midRet, a.returnHighBp], wrs = [a.withdrawalLowBp, midWr, a.withdrawalHighBp];
  const grid = rets.map((ret) => ({ returnBp: ret, cells: wrs.map((wr) => { const t = fiTarget(a.annualSpendMinor, wr); return { withdrawalBp: wr, targetMinor: t, months: monthsToTarget(a.currentMinor, a.monthlySavingMinor, t, ret) }; }) }));
  return { scenarios: [cautious, middle, optimistic], grid, range: { fromMonths: optimistic.months, toMonths: cautious.months, unreachable: cautious.months === null } };
}

/** "about 11 to 19 years", "more than 80 years", "already there". Never a calendar date. */
export function rangeLabel(r: Result["range"]): string {
  const y = (m: number) => Math.max(1, Math.round(m / 12));
  const { fromMonths: a, toMonths: b } = r;
  if (a === 0 && b === 0) return "Your current savings already cover this under every scenario below";
  if (a === null) return "More than 80 years under every scenario below, so something would need to change";
  const from = a === 0 ? "already there" : `${y(a)}`;
  if (b === null) return a === 0 ? "Already there in the optimistic case, and more than 80 years in the cautious one" : `From about ${from} years in the optimistic case to more than 80 in the cautious one`;
  if (b === 0) return "Already there in every scenario below";
  return y(a) === y(b) ? `About ${y(a)} years` : `About ${from} to ${y(b)} years`;
}
