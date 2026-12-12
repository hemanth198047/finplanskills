import { db } from "./db.ts";
import { listAccounts } from "./accounts.ts";
import { listTransactions } from "./transactions.ts";
import { summarizeFlow, spendByCategory, spendByDay, type FlowTx } from "@/domain/cashflow";
import { atLeast } from "@/domain/visibility";
import { daysBetween, todayIn, type Period } from "@/domain/dates";
import { looksLikeTransfer, findPossibleDuplicates } from "@/domain/duplicates";
import type { Ctx } from "./context.ts";

export const STALE_AFTER_DAYS = 14;

export interface Dashboard {
  today: string;
  period: Period;
  flow: { in_minor: number; out_minor: number; net_minor: number };
  prevFlow: { in_minor: number; out_minor: number };
  /** money in cash, bank and deposit (savings) accounts the viewer can see (including totals-only contributions) */
  liquid_minor: number;
  owed_on_cards_minor: number;
  debts_minor: number;
  accounts: { id: string; name: string; kind: string; level: string; redacted: boolean; balance_minor: number; currency: string; confirmed_days_ago: number | null; stale: boolean; owner_name: string }[];
  stale_accounts: number;
  categories: { id: string; name: string; emoji: string; minor: number }[];
  itemised_minor: number;
  not_itemised_minor: number;
  days: { date: string; minor: number }[];
  recent: ReturnType<typeof listTransactions>;
  review: { uncategorised: number; possible_duplicates: number; possible_transfers: number };
  has_accounts: boolean;
  mixed_currency: boolean;
}

export function buildDashboard(ctx: Ctx, period: Period, prev: Period): Dashboard {
  const today = todayIn(ctx.household.time_zone);
  const accts = listAccounts(ctx);
  const currency = ctx.household.currency;
  const mixed = accts.some((a) => a.currency !== currency);
  const counted = accts.filter((a) => a.currency === currency); // totals never add different currencies together
  const countedIds = counted.map((a) => a.id);

  const fetchFlowRows = (p: Period): (FlowTx & { account_id: string })[] => {
    if (!countedIds.length) return [];
    return db().prepare(
      `SELECT account_id, amount_minor, kind, date, currency, category_id FROM transactions
       WHERE household_id=? AND date BETWEEN ? AND ? AND account_id IN (${countedIds.map(() => "?").join(",")})`,
    ).all(ctx.household.id, p.start, p.end, ...countedIds) as any[];
  };
  const rows = fetchFlowRows(period);
  const prevRows = fetchFlowRows(prev);
  const flow = summarizeFlow(rows);
  const prevFlow = summarizeFlow(prevRows);

  const detailIds = new Set(counted.filter((a) => atLeast(a.level, "details")).map((a) => a.id));
  const detailRows = rows.filter((r) => detailIds.has(r.account_id));
  const catTotals = spendByCategory(detailRows);
  const cats = db().prepare("SELECT id, name, emoji FROM categories WHERE household_id=?").all(ctx.household.id) as { id: string; name: string; emoji: string }[];
  const catMap = new Map(cats.map((c) => [c.id, c]));
  const categories = [...catTotals.entries()]
    .map(([id, minor]) => ({ id, name: catMap.get(id)?.name ?? "No category yet", emoji: catMap.get(id)?.emoji ?? "❔", minor }))
    .filter((c) => c.minor > 0).sort((a, b) => b.minor - a.minor);
  const itemised = categories.reduce((s, c) => s + c.minor, 0);

  const dayMap = spendByDay(rows);
  const days = [...dayMap.entries()].map(([date, minor]) => ({ date, minor })).sort((a, b) => a.date.localeCompare(b.date));

  const liquidKinds = new Set(["cash", "bank", "deposit"]);
  const liquid = counted.filter((a) => liquidKinds.has(a.kind)).reduce((s, a) => s + a.balance_minor, 0);
  const cards = counted.filter((a) => a.kind === "card").reduce((s, a) => s + a.balance_minor, 0);
  const loans = counted.filter((a) => a.kind === "loan").reduce((s, a) => s + a.balance_minor, 0);

  const accountsOut = accts.map((a) => {
    const ref = a.balance_confirmed_at ?? a.created_at;
    const ago = ref ? daysBetween(ref.slice(0, 10), today) : null;
    return {
      id: a.id, name: a.name, kind: a.kind, level: a.level, redacted: a.redacted, balance_minor: a.balance_minor, currency: a.currency,
      confirmed_days_ago: ago, stale: a.source === "user_entered" && ago !== null && ago > STALE_AFTER_DAYS && a.kind !== "loan", owner_name: a.owner_name,
    };
  });

  // Review items use only rows the viewer can see in detail.
  const visible = listTransactions(ctx, { start: period.start, end: period.end, limit: 500 });
  const uncategorised = visible.filter((t) => (t.kind === "expense" || t.kind === "income") && !t.category_id).length;
  let dups = 0, transfers = 0;
  const asCand = visible.map((t) => ({ id: t.id, account_id: t.account_id, amount_minor: t.amount_minor, date: t.date, description: t.description }));
  for (let i = 0; i < asCand.length; i++) {
    for (let j = i + 1; j < asCand.length; j++) {
      const a = asCand[i], b = asCand[j];
      if (visible[i].transfer_group_id || visible[j].transfer_group_id) continue;
      if (findPossibleDuplicates(a, [b]).length) dups++;
      else if (looksLikeTransfer(a, b) && visible[i].kind !== "transfer" && visible[j].kind !== "transfer") transfers++;
    }
  }

  return {
    today, period,
    flow: { in_minor: flow.in_minor, out_minor: flow.out_minor, net_minor: flow.net_minor },
    prevFlow: { in_minor: prevFlow.in_minor, out_minor: prevFlow.out_minor },
    liquid_minor: liquid, owed_on_cards_minor: cards, debts_minor: loans,
    accounts: accountsOut, stale_accounts: accountsOut.filter((a) => a.stale).length,
    categories, itemised_minor: itemised, not_itemised_minor: Math.max(flow.out_minor - itemised, 0),
    days, recent: listTransactions(ctx, { limit: 6 }),
    review: { uncategorised, possible_duplicates: dups, possible_transfers: transfers },
    has_accounts: accts.length > 0, mixed_currency: mixed,
  };
}
