import { addDays } from "./dates.ts";

export interface ForecastEvent { date: string; /** signed: money in is positive */ amountMinor: number; label: string; estimate: boolean }
export interface ForecastInput {
  startDate: string; days: number; startBalanceMinor: number;
  /** Dated items. Anything dated on or before startDate (overdue) is assumed to happen on day 0. */
  events: ForecastEvent[];
  /** Spending not covered by a bill, per day, as a positive number. */
  dailySpendMinor: number;
  /** A balance the person wants to stay above (default 0). */
  keepMinor: number;
}
/** The cautious run is deliberately gloomier. These factors are shown to the person. */
export const CAUTIOUS = { spend: 1.2, estimatedBill: 1.15, estimatedIncome: 0.85 } as const;

export type ScenarioName = "expected" | "cautious";
export interface Point { date: string; balanceMinor: number }
export interface Scenario {
  name: ScenarioName; points: Point[]; lowest: Point;
  firstBelowZero: string | null; firstBelowKeep: string | null; endMinor: number;
}

export function runScenario(i: ForecastInput, name: ScenarioName): Scenario {
  const c = name === "cautious";
  const evMinor = (e: ForecastEvent) => {
    if (!c || !e.estimate) return e.amountMinor;
    return Math.round(e.amountMinor * (e.amountMinor < 0 ? CAUTIOUS.estimatedBill : CAUTIOUS.estimatedIncome));
  };
  const daily = Math.round(i.dailySpendMinor * (c ? CAUTIOUS.spend : 1));
  const byDay = new Map<string, number>();
  for (const e of i.events) {
    const d = e.date <= i.startDate ? i.startDate : e.date;
    byDay.set(d, (byDay.get(d) ?? 0) + evMinor(e));
  }
  let bal = i.startBalanceMinor + (byDay.get(i.startDate) ?? 0);
  const points: Point[] = [{ date: i.startDate, balanceMinor: bal }];
  for (let k = 1; k <= i.days; k++) {
    const d = addDays(i.startDate, k);
    bal += (byDay.get(d) ?? 0) - daily;
    points.push({ date: d, balanceMinor: bal });
  }
  const lowest = points.reduce((m, p) => (p.balanceMinor < m.balanceMinor ? p : m), points[0]);
  return {
    name, points, lowest, endMinor: bal,
    firstBelowZero: points.find((p) => p.balanceMinor < 0)?.date ?? null,
    firstBelowKeep: i.keepMinor > 0 ? points.find((p) => p.balanceMinor < i.keepMinor)?.date ?? null : null,
  };
}

export interface Shortfall {
  /** the first day the balance is below zero (or below the level to keep, when `kind` is "keep") */
  date: string; kind: "zero" | "keep"; lowestMinor: number; lowestDate: string;
  /** what happens between today and that day */
  billsMinor: number; incomeMinor: number; everydayMinor: number; daysUntil: number;
  biggestBills: { label: string; date: string; amountMinor: number }[];
  /** income that arrives only after the dip, if any */
  nextIncomeAfter: { label: string; date: string; amountMinor: number } | null;
  /** how much more money would be needed to avoid it */
  gapMinor: number;
}

/** Why the balance dips: what leaves, what arrives, and what comes too late. Everything is derived from the same inputs as the forecast. */
export function explainShortfall(i: ForecastInput, s: Scenario): Shortfall | null {
  const date = s.firstBelowZero ?? s.firstBelowKeep;
  if (!date) return null;
  const kind: "zero" | "keep" = s.firstBelowZero ? "zero" : "keep";
  const c = s.name === "cautious";
  const amt = (e: ForecastEvent) => (!c || !e.estimate ? e.amountMinor : Math.round(e.amountMinor * (e.amountMinor < 0 ? CAUTIOUS.estimatedBill : CAUTIOUS.estimatedIncome)));
  const upTo = i.events.filter((e) => e.date <= date);
  const bills = upTo.filter((e) => e.amountMinor < 0);
  const income = upTo.filter((e) => e.amountMinor > 0);
  const daysUntil = Math.max(0, Math.round((Date.parse(date) - Date.parse(i.startDate)) / 86400000));
  const after = i.events.filter((e) => e.date > date && e.amountMinor > 0).sort((a, b) => a.date.localeCompare(b.date))[0];
  const level = kind === "zero" ? 0 : i.keepMinor;
  return {
    date, kind, lowestMinor: s.lowest.balanceMinor, lowestDate: s.lowest.date, daysUntil,
    billsMinor: bills.reduce((t, e) => t + -amt(e), 0), incomeMinor: income.reduce((t, e) => t + amt(e), 0),
    everydayMinor: Math.round(i.dailySpendMinor * (c ? CAUTIOUS.spend : 1)) * daysUntil,
    biggestBills: bills.map((e) => ({ label: e.label, date: e.date, amountMinor: -amt(e) })).sort((a, b) => b.amountMinor - a.amountMinor).slice(0, 3),
    nextIncomeAfter: after ? { label: after.label, date: after.date, amountMinor: amt(after) } : null,
    gapMinor: Math.max(0, level - s.lowest.balanceMinor),
  };
}
