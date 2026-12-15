import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { listAccounts, ForbiddenError } from "./accounts.ts";
import { canManageHousehold, type Ctx } from "./context.ts";
import { atLeast } from "@/domain/visibility";
import { spendByCategory, type FlowTx } from "@/domain/cashflow";
import { budgetLine, isMonth, monthEnd, monthOf, monthStart, shiftMonth, type BudgetLine } from "@/domain/budget";
import { todayIn } from "@/domain/dates";

export class BudgetError extends Error {}

/** Spending rows the viewer may see in detail, in the household currency. This is the same rule the Home page uses for its category chart. */
function spendRows(ctx: Ctx, from: string, to: string): (FlowTx & { category_id: string | null })[] {
  const ids = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted && a.currency === ctx.household.currency).map((a) => a.id);
  if (!ids.length) return [];
  return db().prepare(
    `SELECT amount_minor, kind, date, currency, category_id FROM transactions WHERE household_id=? AND date BETWEEN ? AND ? AND account_id IN (${ids.map(() => "?").join(",")})`,
  ).all(ctx.household.id, from, to, ...ids) as any[];
}

export interface BudgetRow extends BudgetLine { id: string; categoryId: string; name: string; emoji: string; rollover: boolean; warnPercent: number }
export interface BudgetMonth {
  month: string; lines: BudgetRow[];
  totals: { budgetedMinor: number; spentMinor: number; remainingMinor: number; over: number; near: number };
  /** spending in categories that have no budget */
  unbudgeted: { categoryId: string; name: string; emoji: string; minor: number }[];
  uncategorisedMinor: number;
}

export function budgetMonth(ctx: Ctx, month: string, today = todayIn(ctx.household.time_zone)): BudgetMonth {
  if (!isMonth(month)) throw new BudgetError("Choose a valid month.");
  const defs = db().prepare(
    `SELECT b.id, b.category_id, b.amount_minor, b.rollover, b.warn_percent, b.start_month, c.name, c.emoji FROM budgets b JOIN categories c ON c.id=b.category_id
     WHERE b.household_id=? ORDER BY c.name`,
  ).all(ctx.household.id) as { id: string; category_id: string; amount_minor: number; rollover: number; warn_percent: number; start_month: string; name: string; emoji: string }[];
  const from = defs.some((d) => d.rollover) ? shiftMonth(month, -24) : month;
  const rows = spendRows(ctx, monthStart(from), monthEnd(month));
  const perMonth = new Map<string, FlowTx[]>();
  for (const r of rows) { const k = monthOf(r.date); perMonth.set(k, [...(perMonth.get(k) ?? []), r]); }
  const spendMaps = new Map([...perMonth].map(([k, v]) => [k, spendByCategory(v)]));

  const lines: BudgetRow[] = defs.map((d) => {
    const byMonth = new Map<string, number>();
    for (const [k, m] of spendMaps) byMonth.set(k, m.get(d.category_id) ?? 0);
    const line = budgetLine({ amountMinor: d.amount_minor, rollover: !!d.rollover, warnPercent: d.warn_percent, startMonth: d.start_month }, byMonth, month, today);
    return { ...line, id: d.id, categoryId: d.category_id, name: d.name, emoji: d.emoji, rollover: !!d.rollover, warnPercent: d.warn_percent };
  });
  const budgeted = new Set(defs.map((d) => d.category_id));
  const cats = db().prepare("SELECT id, name, emoji FROM categories WHERE household_id=?").all(ctx.household.id) as { id: string; name: string; emoji: string }[];
  const cmap = new Map(cats.map((c) => [c.id, c]));
  const thisMonth = spendMaps.get(month) ?? new Map<string, number>();
  const unbudgeted = [...thisMonth].filter(([id, m]) => id !== "uncategorised" && !budgeted.has(id) && m > 0)
    .map(([id, minor]) => ({ categoryId: id, name: cmap.get(id)?.name ?? "Unknown", emoji: cmap.get(id)?.emoji ?? "❔", minor })).sort((a, b) => b.minor - a.minor);
  return {
    month, lines, unbudgeted, uncategorisedMinor: Math.max(0, thisMonth.get("uncategorised") ?? 0),
    totals: {
      budgetedMinor: lines.reduce((s, l) => s + l.availableMinor, 0), spentMinor: lines.reduce((s, l) => s + l.spentMinor, 0),
      remainingMinor: lines.reduce((s, l) => s + l.remainingMinor, 0), over: lines.filter((l) => l.state === "over").length, near: lines.filter((l) => l.state === "near").length,
    },
  };
}

/** What each category cost per month over the last three full months. Offered as a starting point, never applied automatically. */
export function recentAverages(ctx: Ctx, today = todayIn(ctx.household.time_zone)): Map<string, number> {
  const cur = monthOf(today);
  const rows = spendRows(ctx, monthStart(shiftMonth(cur, -3)), monthEnd(shiftMonth(cur, -1)));
  const total = spendByCategory(rows);
  return new Map([...total].map(([id, v]) => [id, Math.round(Math.max(0, v) / 3)]));
}

export function listBudgetSettings(ctx: Ctx) {
  return db().prepare("SELECT category_id, amount_minor, rollover, warn_percent FROM budgets WHERE household_id=?").all(ctx.household.id) as { category_id: string; amount_minor: number; rollover: number; warn_percent: number }[];
}

export interface BudgetItem { categoryId: string; /** null removes the budget */ amountMinor: number | null; rollover: boolean }
/** Saves a set of budgets at once. A category not listed is left alone. */
export function saveBudgets(ctx: Ctx, items: BudgetItem[], warnPercent: number, today = todayIn(ctx.household.time_zone)) {
  if (!canManageHousehold(ctx.role)) throw new ForbiddenError("Only adults in the household can change budgets.");
  if (!Number.isInteger(warnPercent) || warnPercent < 50 || warnPercent > 99) throw new BudgetError("Choose a warning level between 50% and 99%.");
  const d = db();
  const cats = new Map((d.prepare("SELECT id, tier FROM categories WHERE household_id=?").all(ctx.household.id) as { id: string; tier: string }[]).map((c) => [c.id, c.tier]));
  let set = 0, removed = 0;
  tx(d, () => {
    for (const i of items) {
      const tier = cats.get(i.categoryId);
      if (!tier) throw new BudgetError("Choose categories from your list.");
      if (i.amountMinor === null) { removed += (d.prepare("DELETE FROM budgets WHERE household_id=? AND category_id=?").run(ctx.household.id, i.categoryId) as { changes: number }).changes; continue; }
      if (tier === "income") throw new BudgetError("Budgets are for spending, not income.");
      if (!Number.isInteger(i.amountMinor) || i.amountMinor <= 0) throw new BudgetError("Budget amounts must be greater than zero. Leave a row empty for no budget.");
      d.prepare(
        `INSERT INTO budgets(id,household_id,category_id,amount_minor,rollover,warn_percent,start_month,created_by,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
         ON CONFLICT(household_id,category_id) DO UPDATE SET amount_minor=excluded.amount_minor, rollover=excluded.rollover, warn_percent=excluded.warn_percent, updated_at=excluded.updated_at`,
      ).run(newId(), ctx.household.id, i.categoryId, i.amountMinor, i.rollover ? 1 : 0, warnPercent, monthOf(today), ctx.memberId, nowIso());
      set++;
    }
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "budgets.saved", targetType: "household", targetId: ctx.household.id, detail: `${set} set, ${removed} removed` });
  return { set, removed };
}
