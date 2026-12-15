import { db } from "./db.ts";
import { listAccounts } from "./accounts.ts";
import { summarizeFlow, type FlowTx } from "@/domain/cashflow";
import { monthOf, monthStart, monthEnd, shiftMonth } from "@/domain/budget";
import { todayIn } from "@/domain/dates";
import type { Ctx } from "./context.ts";

/** Averages over up to 12 full months of activity on accounts you can see. Null with fewer than three months of activity. */
export function suggestedFigures(ctx: Ctx, today = todayIn(ctx.household.time_zone)) {
  const ids = listAccounts(ctx).filter((a) => a.currency === ctx.household.currency).map((a) => a.id);
  if (!ids.length) return null;
  const to = monthEnd(shiftMonth(monthOf(today), -1)), from = monthStart(shiftMonth(monthOf(today), -12));
  const rows = db().prepare(`SELECT amount_minor, kind, date, currency, category_id FROM transactions WHERE account_id IN (${ids.map(() => "?").join(",")}) AND date BETWEEN ? AND ?`).all(...ids, from, to) as unknown as FlowTx[];
  const active = new Set(rows.map((r) => r.date.slice(0, 7)));
  if (active.size < 3) return null;
  const f = summarizeFlow(rows);
  return { months: active.size, yearlySpendMinor: Math.round((f.out_minor / active.size) * 12), monthlyLeftOverMinor: Math.round(f.net_minor / active.size) };
}
