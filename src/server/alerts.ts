import { db, nowIso } from "./db.ts";
import { listAccounts } from "./accounts.ts";
import { listTransactions } from "./transactions.ts";
import { dueSummary } from "./bills.ts";
import { budgetMonth } from "./budgets.ts";
import { debtSummary } from "./debts.ts";
import { atLeast } from "@/domain/visibility";
import { addDays, todayIn } from "@/domain/dates";
import { monthOf } from "@/domain/budget";
import { formatMoney } from "@/domain/money";
import type { Ctx } from "./context.ts";

export class AlertError extends Error {}
export interface Alert { key: string; level: "attention" | "heads_up"; title: string; detail: string; href: string }
export interface AlertSettings { lowBalanceMinor: number | null; largeSpendMinor: number | null }

export function getAlertSettings(ctx: Ctx): AlertSettings {
  const r = db().prepare("SELECT low_balance_minor l, large_spend_minor g FROM alert_settings WHERE member_id=?").get(ctx.memberId) as { l: number | null; g: number | null } | undefined;
  return { lowBalanceMinor: r?.l ?? null, largeSpendMinor: r?.g ?? null };
}
export function saveAlertSettings(ctx: Ctx, s: AlertSettings) {
  if (s.lowBalanceMinor !== null && (!Number.isInteger(s.lowBalanceMinor) || s.lowBalanceMinor < 0)) throw new AlertError("Enter a low-balance amount of zero or more, or leave it empty.");
  if (s.largeSpendMinor !== null && (!Number.isInteger(s.largeSpendMinor) || s.largeSpendMinor <= 0)) throw new AlertError("Enter a large-spend amount above zero, or leave it empty.");
  db().prepare(
    `INSERT INTO alert_settings(member_id,low_balance_minor,large_spend_minor,updated_at) VALUES (?,?,?,?)
     ON CONFLICT(member_id) DO UPDATE SET low_balance_minor=excluded.low_balance_minor, large_spend_minor=excluded.large_spend_minor, updated_at=excluded.updated_at`,
  ).run(ctx.memberId, s.lowBalanceMinor, s.largeSpendMinor, nowIso());
}

/** Alerts are worked out when you look, from what you can see. They are not sent anywhere: there is no email or phone push. */
export function alertsFor(ctx: Ctx, today = todayIn(ctx.household.time_zone)): Alert[] {
  const cur = ctx.household.currency, loc = ctx.household.locale, M = (n: number) => formatMoney(n, cur, loc);
  const out: Alert[] = [];
  const due = dueSummary(ctx, 3, today);
  if (due.overdueCount > 0) out.push({ key: "bills-overdue", level: "attention", title: due.overdueCount === 1 ? "A bill is overdue" : `${due.overdueCount} bills are overdue`, detail: "If it was paid, mark it paid so it stops showing here.", href: "/bills" });
  const soon = due.next.filter((o) => o.status === "due_today" || o.status === "due_soon");
  for (const o of soon.slice(0, 5)) out.push({ key: `bill:${o.bill.id}:${o.dueDate}`, level: "heads_up", title: `${o.bill.name} is due ${o.status === "due_today" ? "today" : o.dueDate}`, detail: `${M(o.amountMinor)}${o.estimate ? " (estimate)" : ""}`, href: `/bills/${o.bill.id}/pay?due=${o.dueDate}` });

  const settings = getAlertSettings(ctx);
  const accts = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted);
  if (settings.lowBalanceMinor !== null) {
    for (const a of accts.filter((x) => ["cash", "bank", "deposit"].includes(x.kind) && x.currency === cur && x.balance_minor < settings.lowBalanceMinor!)) {
      out.push({ key: `low:${a.id}`, level: "attention", title: `${a.name} is below ${M(settings.lowBalanceMinor)}`, detail: `Balance now: ${M(a.balance_minor)}${a.source === "user_entered" ? ". This is a balance worked out from what you entered." : ""}`, href: `/accounts/${a.id}` });
    }
  }
  if (settings.largeSpendMinor !== null) {
    for (const t of listTransactions(ctx, { start: addDays(today, -6), end: today, kind: "expense", limit: 500 }).filter((x) => x.currency === cur && -x.amount_minor >= settings.largeSpendMinor!).slice(0, 5)) {
      out.push({ key: `large:${t.id}`, level: "heads_up", title: `A large payment: ${M(-t.amount_minor)}`, detail: `${t.description || "No description"} on ${t.date}`, href: `/transactions/${t.id}` });
    }
  }
  for (const a of accts.filter((x) => x.source === "user_entered" && x.kind !== "loan" && x.balance_confirmed_at && (Date.parse(today) - Date.parse(x.balance_confirmed_at.slice(0, 10))) / 86400000 > 14)) {
    out.push({ key: `stale:${a.id}`, level: "heads_up", title: `Check the balance of ${a.name}`, detail: "It has not been confirmed for over two weeks.", href: `/accounts/${a.id}` });
  }
  const bm = budgetMonth(ctx, monthOf(today), today);
  for (const l of bm.lines.filter((x) => x.state === "over")) out.push({ key: `budget-over:${l.categoryId}`, level: "attention", title: `${l.emoji} ${l.name} is over budget`, detail: `${M(l.spentMinor)} spent of ${M(l.availableMinor)}`, href: "/budgets" });
  for (const l of bm.lines.filter((x) => x.state === "near")) out.push({ key: `budget-near:${l.categoryId}`, level: "heads_up", title: `${l.emoji} ${l.name} is close to its budget`, detail: `${M(l.spentMinor)} spent of ${M(l.availableMinor)}`, href: "/budgets" });
  const ds = debtSummary(ctx, today);
  if (ds.stale > 0) out.push({ key: "debts-stale", level: "heads_up", title: ds.stale === 1 ? "A loan balance needs updating" : `${ds.stale} loan balances need updating`, detail: "They have not been updated for over 45 days.", href: "/debts" });
  return out.sort((a, b) => (a.level === b.level ? a.key.localeCompare(b.key) : a.level === "attention" ? -1 : 1));
}
