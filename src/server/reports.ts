import { db } from "./db.ts";
import { listAccounts } from "./accounts.ts";
import { listTransactions, type TxView } from "./transactions.ts";
import { summarizeFlow, spendByCategory, type FlowTx } from "@/domain/cashflow";
import { atLeast } from "@/domain/visibility";
import { monthOf, monthStart, monthEnd, shiftMonth } from "@/domain/budget";
import { currencyExponent, minorToMajor } from "@/domain/money";
import type { Period } from "@/domain/dates";
import type { Ctx } from "./context.ts";

export interface Report {
  period: Period; currency: string;
  totals: { inMinor: number; outMinor: number; netMinor: number };
  /** share of money in that was left over, as a whole percent; null when nothing came in */
  leftOverPercent: number | null;
  months: { month: string; inMinor: number; outMinor: number; netMinor: number }[];
  categories: { id: string; name: string; emoji: string; minor: number; sharePercent: number }[];
  notItemisedMinor: number;
  largest: Pick<TxView, "id" | "date" | "description" | "amount_minor" | "category_name" | "account_name">[];
  /** accounts counted only as totals, so their spending is in the totals but not itemised */
  totalsOnlyAccounts: number;
  mixedCurrency: boolean;
}

export function buildReport(ctx: Ctx, period: Period): Report {
  const cur = ctx.household.currency;
  const accts = listAccounts(ctx);
  const counted = accts.filter((a) => a.currency === cur);
  const ids = counted.map((a) => a.id);
  const rows = ids.length ? db().prepare(
    `SELECT account_id, amount_minor, kind, date, currency, category_id FROM transactions WHERE household_id=? AND date BETWEEN ? AND ? AND account_id IN (${ids.map(() => "?").join(",")})`,
  ).all(ctx.household.id, period.start, period.end, ...ids) as unknown as (FlowTx & { account_id: string })[] : [];
  const total = summarizeFlow(rows);
  const detail = new Set(counted.filter((a) => atLeast(a.level, "details")).map((a) => a.id));
  const detailRows = rows.filter((r) => detail.has(r.account_id));

  const months: Report["months"] = [];
  for (let m = monthOf(period.start); m <= monthOf(period.end); m = shiftMonth(m, 1)) {
    const f = summarizeFlow(rows.filter((r) => r.date >= monthStart(m) && r.date <= monthEnd(m) && r.date >= period.start && r.date <= period.end));
    months.push({ month: m, inMinor: f.in_minor, outMinor: f.out_minor, netMinor: f.net_minor });
  }

  const cats = new Map((db().prepare("SELECT id, name, emoji FROM categories WHERE household_id=?").all(ctx.household.id) as { id: string; name: string; emoji: string }[]).map((c) => [c.id, c]));
  const by = [...spendByCategory(detailRows).entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const itemised = by.reduce((s, [, v]) => s + v, 0);
  const categories = by.map(([id, minor]) => ({ id, name: cats.get(id)?.name ?? "No category yet", emoji: cats.get(id)?.emoji ?? "❔", minor, sharePercent: itemised ? Math.round((minor / itemised) * 100) : 0 }));

  const largest = listTransactions(ctx, { start: period.start, end: period.end, kind: "expense", limit: 5000 })
    .filter((t) => t.currency === cur).sort((a, b) => a.amount_minor - b.amount_minor).slice(0, 5)
    .map((t) => ({ id: t.id, date: t.date, description: t.description, amount_minor: t.amount_minor, category_name: t.category_name, account_name: t.account_name }));

  return {
    period, currency: cur, totals: { inMinor: total.in_minor, outMinor: total.out_minor, netMinor: total.net_minor },
    leftOverPercent: total.in_minor > 0 ? Math.round((total.net_minor / total.in_minor) * 100) : null,
    months, categories, notItemisedMinor: Math.max(total.out_minor - itemised, 0), largest,
    totalsOnlyAccounts: counted.filter((a) => !atLeast(a.level, "details")).length, mixedCurrency: accts.some((a) => a.currency !== cur),
  };
}

/** Spreadsheet programs run text that starts with = + - or @ as a formula. Neutralise it. */
export function csvCell(v: string | number | null | undefined): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const csvRow = (cells: (string | number | null | undefined)[]) => cells.map(csvCell).join(",");
const dec = (minor: number, cur: string) => minorToMajor(minor, cur).toFixed(currencyExponent(cur));

export function reportCsv(r: Report): string {
  const c = r.currency;
  const lines = [csvRow(["Section", "Label", `Money in (${c})`, `Money out (${c})`, `Net (${c})`])];
  for (const m of r.months) lines.push(csvRow(["Month", m.month, dec(m.inMinor, c), dec(m.outMinor, c), dec(m.netMinor, c)]));
  lines.push(csvRow(["Total", `${r.period.start} to ${r.period.end}`, dec(r.totals.inMinor, c), dec(r.totals.outMinor, c), dec(r.totals.netMinor, c)]));
  for (const x of r.categories) lines.push(csvRow(["Category", x.name, "", dec(x.minor, c), ""]));
  if (r.notItemisedMinor > 0) lines.push(csvRow(["Category", "Not itemised (accounts shared as totals only)", "", dec(r.notItemisedMinor, c), ""]));
  return lines.join("\r\n") + "\r\n";
}
