import { db, nowIso } from "./db.ts";
import { listAccounts } from "./accounts.ts";
import { listDebts, type DebtView } from "./debts.ts";
import { todayIn } from "@/domain/dates";
import { LIABILITY_KINDS, type AccountKind } from "@/domain/types";
import type { Ctx } from "./context.ts";

export interface NetWorthLine { key: string; name: string; kind: AccountKind | "debt"; minor: number; redacted: boolean; source: "account" | "typed_debt"; simulated: boolean; staleDays: number | null }
export interface NetWorth {
  currency: string; today: string;
  assets: NetWorthLine[]; liabilities: NetWorthLine[];
  assetsMinor: number; liabilitiesMinor: number; netMinor: number;
  /** accounts in another currency are never added to these totals */
  otherCurrency: number;
  /** typed-in debts left out because a linked account already carries the balance */
  debtsAlreadyCounted: number;
  /** investable money for independence planning: cash, bank, deposit and investment accounts */
  investableMinor: number;
}

/** Built only from accounts and debts the viewer can see. Totals-only accounts count in the totals but are not named. */
export function netWorth(ctx: Ctx, today = todayIn(ctx.household.time_zone)): NetWorth {
  const cur = ctx.household.currency;
  const accts = listAccounts(ctx);
  const same = accts.filter((a) => a.currency === cur);
  const assets: NetWorthLine[] = [], liabilities: NetWorthLine[] = [];
  const line = (a: (typeof accts)[number]): NetWorthLine => ({ key: a.id, name: a.name, kind: a.kind, minor: a.balance_minor, redacted: a.redacted, source: "account", simulated: !!a.simulated,
    staleDays: a.source === "user_entered" && a.balance_confirmed_at ? Math.floor((Date.parse(today) - Date.parse(a.balance_confirmed_at.slice(0, 10))) / 86400000) : null });
  for (const a of same) {
    if (LIABILITY_KINDS.includes(a.kind)) liabilities.push({ ...line(a), minor: -a.balance_minor });
    else assets.push(line(a));
  }
  const countedIds = new Set(same.map((a) => a.id));
  let already = 0;
  for (const d of listDebts(ctx).filter((x) => x.balance_minor > 0)) {
    if (d.account_id && countedIds.has(d.account_id)) { already++; continue; }
    liabilities.push(debtLine(d));
  }
  const assetsMinor = assets.reduce((s, x) => s + x.minor, 0), liabilitiesMinor = liabilities.reduce((s, x) => s + x.minor, 0);
  const investable = new Set(["cash", "bank", "deposit", "investment"]);
  return { currency: cur, today, assets, liabilities, assetsMinor, liabilitiesMinor, netMinor: assetsMinor - liabilitiesMinor, otherCurrency: accts.length - same.length, debtsAlreadyCounted: already,
    investableMinor: assets.filter((x) => investable.has(x.kind)).reduce((s, x) => s + x.minor, 0) };
}
const debtLine = (d: DebtView): NetWorthLine => ({ key: d.id, name: d.name, kind: "debt", minor: d.balance_minor, redacted: false, source: "typed_debt", simulated: false,
  staleDays: null });

/** One snapshot per person per day, replaced if you open the page again that day. */
export function saveSnapshot(ctx: Ctx, nw: NetWorth) {
  db().prepare(
    `INSERT INTO net_worth_snapshots(member_id,date,currency,assets_minor,liabilities_minor,created_at) VALUES (?,?,?,?,?,?)
     ON CONFLICT(member_id,date) DO UPDATE SET assets_minor=excluded.assets_minor, liabilities_minor=excluded.liabilities_minor, currency=excluded.currency, created_at=excluded.created_at`,
  ).run(ctx.memberId, nw.today, nw.currency, nw.assetsMinor, nw.liabilitiesMinor, nowIso());
}
export function snapshots(ctx: Ctx, limit = 36) {
  return (db().prepare("SELECT date, assets_minor, liabilities_minor, currency FROM net_worth_snapshots WHERE member_id=? AND currency=? ORDER BY date DESC LIMIT ?").all(ctx.memberId, ctx.household.currency, limit) as
    { date: string; assets_minor: number; liabilities_minor: number; currency: string }[]).reverse();
}
