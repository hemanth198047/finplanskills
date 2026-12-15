import { db, nowIso } from "./db.ts";
import { buildDashboard } from "./dashboard.ts";
import { budgetMonth } from "./budgets.ts";
import { dueSummary } from "./bills.ts";
import { listGoals, earmarkWarnings } from "./goals.ts";
import { listDebts } from "./debts.ts";
import { formatMoney, currencyExponent } from "@/domain/money";
import { monthOf, shiftMonth, monthStart } from "@/domain/budget";
import { periodFor, todayIn } from "@/domain/dates";
import type { Ctx } from "./context.ts";

export interface Suggestion {
  key: string;            // stable, so a dismissal sticks. Monthly ideas include the month.
  priority: number;       // lower comes first
  title: string;
  body: string;
  /** The facts behind the idea, in plain words. Shown with every suggestion. */
  evidence: string[];
  action?: { href: string; label: string };
}

/** Thresholds are stated here and on the page. */
export const RULES = {
  spendJumpPercent: 30, spendJumpMinUnits: 500, spendPrevMinUnits: 100,
  uncategorisedMin: 5, highRateBp: 2400, emergencyMonthsLow: 3,
} as const;

export function suggestionsFor(ctx: Ctx, today = todayIn(ctx.household.time_zone), opts: { includeDismissed?: boolean } = {}): Suggestion[] {
  const cur = ctx.household.currency, loc = ctx.household.locale;
  const M = (n: number) => formatMoney(n, cur, loc);
  const unit = 10 ** currencyExponent(cur);
  const month = monthOf(today), last = shiftMonth(month, -1), before = shiftMonth(month, -2);
  const out: Suggestion[] = [];

  // 1. A category that rose a lot last month.
  const dLast = buildDashboard(ctx, periodFor("month", monthStart(last)), periodFor("month", monthStart(before)));
  const dBefore = buildDashboard(ctx, periodFor("month", monthStart(before)), periodFor("month", monthStart(shiftMonth(before, -1))));
  const beforeBy = new Map(dBefore.categories.map((c) => [c.id, c.minor]));
  for (const c of dLast.categories) {
    const p = beforeBy.get(c.id) ?? 0;
    if (p >= RULES.spendPrevMinUnits * unit && c.minor >= p * (1 + RULES.spendJumpPercent / 100) && c.minor - p >= RULES.spendJumpMinUnits * unit) {
      out.push({ key: `spend-up:${c.id}:${last}`, priority: 30, title: `${c.emoji} ${c.name} was higher than the month before`,
        body: "This is not good or bad by itself. It may be a one-off, so take a quick look at what was in it.",
        evidence: [`${last}: ${M(c.minor)}`, `${before}: ${M(p)}`, `That is ${Math.round(((c.minor - p) / p) * 100)}% more (ideas appear from ${RULES.spendJumpPercent}% and ${M(RULES.spendJumpMinUnits * unit)} more). Based on transactions you can see.`],
        action: { href: `/transactions?cat=${c.id}&p=month&d=${monthStart(last)}`, label: "See the transactions" } });
    }
  }

  // 2. Budgets over this month.
  const bm = budgetMonth(ctx, month, today);
  for (const l of bm.lines.filter((x) => x.state === "over")) {
    out.push({ key: `budget-over:${l.categoryId}:${month}`, priority: 20, title: `${l.emoji} ${l.name} has gone past its budget`,
      body: "You can raise the budget if it was too tight, or keep an eye on the rest of the month.",
      evidence: [`Available this month: ${M(l.availableMinor)}`, `Spent so far: ${M(l.spentMinor)}`], action: { href: "/budgets", label: "Open budgets" } });
  }

  // 3. Uncategorised transactions.
  const dNow = buildDashboard(ctx, periodFor("month", monthStart(month)), periodFor("month", monthStart(last)));
  if (dNow.review.uncategorised >= RULES.uncategorisedMin) {
    out.push({ key: `uncategorised:${month}`, priority: 40, title: "Some transactions have no category yet",
      body: "Adding categories makes budgets and reviews more accurate.",
      evidence: [`${dNow.review.uncategorised} transactions this month have no category (ideas appear from ${RULES.uncategorisedMin}).`], action: { href: "/transactions?cat=none", label: "Add categories" } });
  }

  // 4. Balances you typed in a while ago.
  for (const a of dNow.accounts.filter((x) => x.stale && !x.redacted)) {
    out.push({ key: `stale:${a.id}:${month}`, priority: 50, title: `Check the balance of ${a.name}`,
      body: "Forecasts and totals lean on this number, and it has not been confirmed for a while.",
      evidence: [`Last confirmed ${a.confirmed_days_ago} days ago`, "The balance was entered by you, not imported."], action: { href: `/accounts/${a.id}`, label: "Open the account" } });
  }

  // 5. Debts.
  const debts = listDebts(ctx).filter((d) => d.balance_minor > 0);
  for (const d of debts) {
    const interest = Math.round((d.balance_minor * d.rate_bp) / 120000);
    if (d.rate_bp > 0 && d.payment_minor <= interest) {
      out.push({ key: `debt-stuck:${d.id}:${month}`, priority: 10, title: `${d.name}: the payment does not cover the interest`,
        body: "The balance will not go down on its own. Even a small extra amount, or asking the lender about options, can change this.",
        evidence: [`Monthly payment you entered: ${M(d.payment_minor)}`, `Interest added each month (about): ${M(interest)}`, "Worked out from the balance and rate you entered."], action: { href: "/debts/plan", label: "Try extra payments" } });
    } else if (d.rate_bp >= RULES.highRateBp) {
      out.push({ key: `debt-high:${d.id}:${month}`, priority: 25, title: `${d.name} has a high interest rate`,
        body: "Extra money usually saves the most interest when it goes to the highest-rate debt first. Check for any early-repayment charges.",
        evidence: [`Rate you entered: ${d.rate_bp / 100}% a year`, `Still owed: ${M(d.balance_minor)}`, `Interest added each month (about): ${M(interest)}`], action: { href: "/debts/plan", label: "Compare payoff plans" } });
    }
  }

  // 6. Goals that are behind.
  const goals = listGoals(ctx, {}, today);
  for (const g of goals) {
    if (g.progress && (g.progress.state === "behind" || g.progress.state === "overdue")) {
      out.push({ key: `goal-behind:${g.id}:${month}`, priority: 35, title: `${g.name} is running behind`,
        body: g.progress.state === "overdue" ? "The date has passed. You could move the date or the target so the goal still feels fair." : "You could set aside a little more, or move the date. Both are fine.",
        evidence: [`Set aside: ${M(g.progress.savedMinor)} of ${M(g.progress.targetMinor)}`, ...(g.progress.expectedByNowMinor !== null ? [`Expected by now for an even pace: ${M(g.progress.expectedByNowMinor)}`] : []), ...(g.progress.monthlyNeededMinor !== null ? [`To finish on time: about ${M(g.progress.monthlyNeededMinor)} a month`] : [])],
        action: { href: `/goals/${g.id}`, label: "Open the goal" } });
    }
    if (g.coverage && (g.coverage.state === "building" || g.coverage.state === "none") && g.coverage.months !== null && g.coverage.months < RULES.emergencyMonthsLow) {
      out.push({ key: `emergency-low:${g.id}:${month}`, priority: 45, title: "Your emergency fund is still building",
        body: "Many people aim for 3 to 6 months of essential spending. The right amount depends on your situation, so treat this as a direction, not a test.",
        evidence: [`Covers about ${g.coverage.months} months of essentials`, `Target you chose: ${g.coverage.targetMonths} months`], action: { href: `/goals/${g.id}`, label: "Open the emergency fund" } });
    }
  }
  for (const w of earmarkWarnings(ctx, today)) {
    out.push({ key: `earmark:${w.accountId}:${month}`, priority: 15, title: `Goals tied to ${w.name} add up to more than it holds`,
      body: "Goal amounts are tracked on paper, not in the bank. Some of that money may have been spent.",
      evidence: [`Account balance: ${M(w.balanceMinor)}`, `Goals tied to it: ${M(w.earmarkedMinor)}`], action: { href: "/goals", label: "Open goals" } });
  }

  // 7. Bills overdue.
  const due = dueSummary(ctx, 14, today);
  if (due.overdueCount > 0) {
    out.push({ key: `bills-overdue:${month}`, priority: 5, title: due.overdueCount === 1 ? "A bill looks overdue" : `${due.overdueCount} bills look overdue`,
      body: "If it was paid, mark it paid so it stops showing here. If not, paying soon can avoid late fees.",
      evidence: [`${due.overdueCount} due date${due.overdueCount === 1 ? "" : "s"} passed without being marked paid.`], action: { href: "/bills", label: "Open bills" } });
  }

  const dismissed = new Set((db().prepare("SELECT key FROM suggestion_dismissals WHERE member_id=?").all(ctx.memberId) as { key: string }[]).map((r) => r.key));
  return out.filter((s) => opts.includeDismissed || !dismissed.has(s.key)).sort((a, b) => a.priority - b.priority || a.key.localeCompare(b.key));
}

export function dismissSuggestion(ctx: Ctx, key: string) {
  if (!key || key.length > 200) return;
  db().prepare("INSERT OR IGNORE INTO suggestion_dismissals(member_id,key,created_at) VALUES (?,?,?)").run(ctx.memberId, key, nowIso());
}
export function restoreSuggestions(ctx: Ctx) { db().prepare("DELETE FROM suggestion_dismissals WHERE member_id=?").run(ctx.memberId); }
export function dismissedCount(ctx: Ctx) { return (db().prepare("SELECT COUNT(*) c FROM suggestion_dismissals WHERE member_id=?").get(ctx.memberId) as { c: number }).c; }
