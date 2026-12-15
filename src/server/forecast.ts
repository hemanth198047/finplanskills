import { db } from "./db.ts";
import { listAccounts } from "./accounts.ts";
import { occurrences, LOOKBACK_DAYS } from "./bills.ts";
import type { Ctx } from "./context.ts";
import { addDays, daysBetween, todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { summarizeFlow } from "@/domain/cashflow";
import { explainShortfall, runScenario, type ForecastEvent, type ForecastInput, type Scenario, type Shortfall } from "@/domain/forecast";

export const HISTORY_DAYS = 90;
/** Fewer days of history than this, and everyday spending is left at zero until the person sets it. */
export const MIN_HISTORY_DAYS = 14;
const LIQUID = new Set(["cash", "bank", "deposit"]);

export interface ForecastResult {
  today: string; days: number; currency: string; startBalanceMinor: number; accountCount: number; includesSimulated: boolean;
  events: (ForecastEvent & { billId: string })[];
  /** bills paid from an account that is not counted in the starting balance (for example a credit card) */
  leftOut: { label: string }[];
  hasIncome: boolean;
  daily: { minor: number; source: "history" | "override" | "too_little_history"; windowDays: number; spentMinor: number; linkedMinor: number };
  keepMinor: number;
  expected: Scenario; cautious: Scenario;
  shortfallExpected: Shortfall | null; shortfallCautious: Shortfall | null;
  input: ForecastInput;
}

export interface ForecastOptions { days?: number; dailyOverrideMinor?: number | null; keepMinor?: number }

export function buildForecast(ctx: Ctx, opts: ForecastOptions = {}, today = todayIn(ctx.household.time_zone)): ForecastResult {
  const days = opts.days && [30, 60, 90].includes(opts.days) ? opts.days : 30;
  const currency = ctx.household.currency;
  const accts = listAccounts(ctx).filter((a) => a.currency === currency);
  const liquid = accts.filter((a) => LIQUID.has(a.kind));
  const startBalance = liquid.reduce((s, a) => s + a.balance_minor, 0);
  const kindById = new Map(accts.map((a) => [a.id, a.kind]));

  // Dated items: unsettled bills and expected income. Items paid from an account we do not count (a card) are left out and listed.
  const events: ForecastResult["events"] = [], leftOut: { label: string }[] = [];
  for (const o of occurrences(ctx, addDays(today, -LOOKBACK_DAYS), addDays(today, days), today)) {
    if (o.settled || o.bill.currency !== currency) continue;
    const k = o.bill.account_id ? kindById.get(o.bill.account_id) : undefined;
    if (k && !LIQUID.has(k)) { if (!leftOut.some((l) => l.label === o.bill.name)) leftOut.push({ label: o.bill.name }); continue; }
    events.push({ billId: o.bill.id, date: o.dueDate, amountMinor: o.bill.direction === "in" ? o.amountMinor : -o.amountMinor, label: o.bill.name, estimate: o.estimate });
  }

  // Everyday spending: recent spending the person can see, minus payments already linked to a bill (those are modelled as bills).
  const detailIds = accts.filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => a.id);
  let windowDays = 0, spent = 0, linked = 0;
  if (detailIds.length) {
    const ph = detailIds.map(() => "?").join(",");
    const from = addDays(today, -(HISTORY_DAYS - 1));
    const oldest = (db().prepare(`SELECT MIN(date) d FROM transactions WHERE account_id IN (${ph})`).get(...detailIds) as { d: string | null }).d;
    if (oldest) windowDays = Math.min(HISTORY_DAYS, daysBetween(oldest, today) + 1);
    const rows = db().prepare(
      `SELECT t.id, t.amount_minor, t.kind, t.date, t.currency, t.category_id, (SELECT 1 FROM bill_occurrences o WHERE o.transaction_id=t.id) linked
       FROM transactions t WHERE t.account_id IN (${ph}) AND t.date BETWEEN ? AND ?`,
    ).all(...detailIds, from, today) as unknown as (Parameters<typeof summarizeFlow>[0][number] & { linked: number | null })[];
    spent = summarizeFlow(rows.filter((r) => !r.linked)).out_minor;
    linked = summarizeFlow(rows.filter((r) => r.linked)).out_minor;
  }
  const override = opts.dailyOverrideMinor != null && opts.dailyOverrideMinor >= 0 ? opts.dailyOverrideMinor : null;
  const enough = windowDays >= MIN_HISTORY_DAYS;
  const dailyMinor = override ?? (enough ? Math.round(spent / windowDays) : 0);
  const daily = { minor: dailyMinor, source: override !== null ? "override" as const : enough ? "history" as const : "too_little_history" as const, windowDays, spentMinor: spent, linkedMinor: linked };

  const input: ForecastInput = { startDate: today, days, startBalanceMinor: startBalance, events, dailySpendMinor: dailyMinor, keepMinor: Math.max(0, opts.keepMinor ?? 0) };
  const expected = runScenario(input, "expected"), cautious = runScenario(input, "cautious");
  return {
    today, days, currency, startBalanceMinor: startBalance, accountCount: liquid.length, includesSimulated: liquid.some((a) => a.simulated === 1),
    events, leftOut, hasIncome: events.some((e) => e.amountMinor > 0), daily, keepMinor: input.keepMinor,
    expected, cautious, shortfallExpected: explainShortfall(input, expected), shortfallCautious: explainShortfall(input, cautious), input,
  };
}
