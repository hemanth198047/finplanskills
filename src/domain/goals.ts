import { addDays, daysBetween, daysInMonth, parseISO, toISO } from "./dates.ts";

export type Repeat = "none" | "quarterly" | "half_yearly" | "yearly";
export const REPEAT_LABEL: Record<Repeat, string> = { none: "Does not repeat", quarterly: "Every 3 months", half_yearly: "Every 6 months", yearly: "Every year" };
const REPEAT_MONTHS: Record<Exclude<Repeat, "none">, number> = { quarterly: 3, half_yearly: 6, yearly: 12 };
const DAYS_PER_MONTH = 30.4375;

/** The next due date after `date` for a repeating sinking fund. The day of the month is kept, clamped to month end. */
export function nextCycleDate(date: string, repeat: Repeat): string | null {
  if (repeat === "none") return null;
  const { y, m, d } = parseISO(date);
  const t = (m - 1) + REPEAT_MONTHS[repeat];
  const yy = y + Math.floor(t / 12), mm = (t % 12) + 1;
  return toISO(yy, mm, Math.min(d, daysInMonth(yy, mm)));
}

/** Whole months from today to a date, counted up, at least 1 while the date is still ahead. 0 once it has arrived. */
export function monthsLeft(today: string, target: string): number {
  const d = daysBetween(today, target);
  return d <= 0 ? 0 : Math.max(1, Math.ceil(d / DAYS_PER_MONTH));
}

export type PaceState = "done" | "ahead" | "on_track" | "a_little_behind" | "behind" | "overdue" | "no_date";
export interface GoalInput {
  targetMinor: number; savedMinor: number; startDate: string; targetDate: string | null; today: string;
  /** Net money set aside in each of the last 90 days, newest data included. Used for the pace. */
  last90NetMinor: number;
}
export interface GoalProgress {
  savedMinor: number; targetMinor: number; remainingMinor: number; percent: number; done: boolean;
  monthsLeft: number | null;
  /** What to set aside each month to arrive on the date, rounded up to a whole minor unit. */
  monthlyNeededMinor: number | null;
  /** Where a steady line from the start date to the target date would be today. */
  expectedByNowMinor: number | null;
  state: PaceState;
  /** Average set aside per month over the last 90 days (never negative). */
  recentMonthlyMinor: number;
  /** When the target would be reached if the recent pace continued. An estimate. */
  projectedDate: string | null;
}

export function goalProgress(i: GoalInput): GoalProgress {
  const saved = Math.max(0, i.savedMinor);
  const remaining = Math.max(0, i.targetMinor - saved);
  const done = saved >= i.targetMinor;
  const percent = Math.min(100, Math.floor((saved / i.targetMinor) * 100));
  const recent = Math.max(0, Math.round((i.last90NetMinor / 90) * DAYS_PER_MONTH));
  const projected = !done && recent > 0 ? addDays(i.today, Math.ceil((remaining / recent) * DAYS_PER_MONTH)) : null;
  let months: number | null = null, needed: number | null = null, expected: number | null = null;
  let state: PaceState = done ? "done" : "no_date";
  if (i.targetDate) {
    months = monthsLeft(i.today, i.targetDate);
    if (!done) needed = months > 0 ? Math.ceil(remaining / months) : remaining;
    const total = daysBetween(i.startDate, i.targetDate), elapsed = daysBetween(i.startDate, i.today);
    expected = total > 0 ? Math.round(i.targetMinor * Math.min(1, Math.max(0, elapsed / total))) : i.targetMinor;
    if (!done) {
      if (months === 0) state = "overdue";
      else if (saved > expected * 1.1) state = "ahead";
      else if (saved >= expected) state = "on_track";
      else if (saved >= expected * 0.8) state = "a_little_behind";
      else state = "behind";
    }
  }
  return { savedMinor: saved, targetMinor: i.targetMinor, remainingMinor: remaining, percent, done, monthsLeft: months, monthlyNeededMinor: needed, expectedByNowMinor: expected, state, recentMonthlyMinor: recent, projectedDate: projected };
}

export type CoverageState = "no_data" | "none" | "building" | "reached";
export interface Coverage {
  /** whole months of essential spending the savings would cover, to one decimal place, rounded down */
  months: number | null; targetMonths: number; targetMinor: number | null; gapMinor: number | null; state: CoverageState;
}
/** How many months of essential spending the emergency savings would cover. Never rounds up, so it does not overstate safety. */
export function emergencyCoverage(savedMinor: number, monthlyEssentialsMinor: number | null, targetMonths: number): Coverage {
  if (!monthlyEssentialsMinor || monthlyEssentialsMinor <= 0) return { months: null, targetMonths, targetMinor: null, gapMinor: null, state: "no_data" };
  const saved = Math.max(0, savedMinor);
  const months = Math.floor((saved / monthlyEssentialsMinor) * 10) / 10;
  const target = monthlyEssentialsMinor * targetMonths;
  return { months, targetMonths, targetMinor: target, gapMinor: Math.max(0, target - saved), state: saved === 0 ? "none" : saved >= target ? "reached" : "building" };
}
