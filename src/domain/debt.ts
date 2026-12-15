// Deterministic loan maths. Nothing here uses AI or randomness.
// Assumptions (shown to the person on the plan page): fixed yearly rate / 12 charged on the
// balance each month, payments made on time, no new borrowing, no fees or prepayment charges.

export type Strategy = "minimum" | "avalanche" | "snowball";
export interface DebtInput { id: string; name: string; balanceMinor: number; rateBp: number; paymentMinor: number }
export interface DebtResult { id: string; name: string; paidOffMonth: number | null; interestMinor: number }
export interface PlanResult {
  strategy: Strategy; months: number | null; interestMinor: number; paidMinor: number;
  debts: DebtResult[]; order: string[];
  /** debts whose payment does not even cover the monthly interest, so the balance never falls without extra money */
  stuck: string[];
}
export const MAX_MONTHS = 600;

const monthlyInterest = (balance: number, rateBp: number) => Math.round((balance * rateBp) / 120000);

/** Monthly payment for a new loan (standard EMI formula), rounded up to the next minor unit. */
export function emiFor(principalMinor: number, rateBp: number, months: number): number | null {
  if (!(principalMinor > 0) || !Number.isInteger(months) || months < 1) return null;
  if (rateBp === 0) return Math.ceil(principalMinor / months);
  const r = rateBp / 120000;
  return Math.ceil((principalMinor * r) / (1 - Math.pow(1 + r, -months)));
}

/** Order in which extra money is aimed at the debts. */
export function priorityOrder(debts: DebtInput[], s: Strategy): string[] {
  const live = debts.filter((d) => d.balanceMinor > 0);
  const key = (d: DebtInput) => (s === "snowball" ? [d.balanceMinor, -d.rateBp] : [-d.rateBp, d.balanceMinor]);
  return live.sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] || a.name.localeCompare(b.name); }).map((d) => d.id);
}

/**
 * Month-by-month payoff. Every month each debt gets interest, then its own payment, then all
 * leftover money (extra + payments freed by debts already cleared) goes to the first debt in
 * priority order. "minimum" pays only the stated payments and does not roll freed money over.
 */
export function simulate(debts: DebtInput[], extraMinor: number, strategy: Strategy): PlanResult {
  const live = debts.filter((d) => d.balanceMinor > 0).map((d) => ({ ...d, bal: d.balanceMinor, interest: 0, done: null as number | null }));
  const order = priorityOrder(live, strategy === "minimum" ? "avalanche" : strategy);
  const stuck = live.filter((d) => d.paymentMinor <= monthlyInterest(d.balanceMinor, d.rateBp) && d.balanceMinor > 0 && d.rateBp > 0).map((d) => d.id);
  let paid = 0, month = 0;
  const pool0 = strategy === "minimum" ? 0 : Math.max(0, extraMinor);
  while (live.some((d) => d.bal > 0) && month < MAX_MONTHS) {
    month++;
    let pool = pool0;
    for (const d of live) if (d.bal > 0) d.interest += monthlyInterest(d.bal, d.rateBp), d.bal += monthlyInterest(d.bal, d.rateBp);
    for (const d of live) {
      if (d.bal <= 0) { if (strategy !== "minimum") pool += d.paymentMinor; continue; }
      const p = Math.min(d.paymentMinor, d.bal); d.bal -= p; paid += p;
      if (d.bal === 0) { d.done = month; }
    }
    if (pool > 0) for (const id of order) {
      const d = live.find((x) => x.id === id)!;
      if (d.bal <= 0) continue;
      const p = Math.min(pool, d.bal); d.bal -= p; pool -= p; paid += p;
      if (d.bal === 0) d.done = month;
      if (pool === 0) break;
    }
  }
  const finished = live.every((d) => d.bal === 0);
  return {
    strategy, months: finished ? month : null, interestMinor: live.reduce((a, d) => a + d.interest, 0), paidMinor: paid,
    debts: live.map((d) => ({ id: d.id, name: d.name, paidOffMonth: d.done, interestMinor: d.interest })), order, stuck,
  };
}

export const STRATEGY_LABEL: Record<Strategy, { title: string; blurb: string }> = {
  minimum: { title: "Just the regular payments", blurb: "Keep paying each EMI or minimum as you do now." },
  avalanche: { title: "Highest interest first", blurb: "Put any extra money on the debt with the highest interest rate. Usually the least interest overall." },
  snowball: { title: "Smallest balance first", blurb: "Clear the smallest debt first for early wins, then move on. Often costs a little more interest." },
};
