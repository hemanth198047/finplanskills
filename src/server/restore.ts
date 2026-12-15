import { z } from "zod";
import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { isValidISODate, todayIn } from "@/domain/dates";
import { canManageHousehold, type Ctx } from "./context.ts";

export class RestoreError extends Error {}
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

const date = z.string().refine(isValidISODate, "bad date");
const money = z.number().int().safe();
const text = (n: number) => z.string().max(n);
const cur = z.string().regex(/^[A-Z]{3}$/);
const opt = <T extends z.ZodTypeAny>(t: T) => t.nullish().transform((v) => v ?? null);

const Account = z.object({ id: text(80), name: text(80).min(1), kind: z.enum(["cash", "bank", "card", "deposit", "loan", "investment", "asset", "other"]), currency: cur, balanceMinor: money, simulated: z.boolean().optional(), archived: z.boolean().optional() });
const Tx = z.object({
  id: opt(text(80)), accountId: text(80), date, kind: z.enum(["income", "expense", "transfer", "refund", "lend", "borrow", "repay"]), amountMinor: money, currency: cur,
  description: text(300).default(""), category: opt(text(80)), scope: z.enum(["shared", "personal"]).default("personal"), notes: opt(text(1000)),
  source: z.enum(["user_entered", "imported", "inferred"]).default("user_entered"), verification: z.enum(["confirmed", "unconfirmed"]).default("confirmed"), transferGroupId: opt(text(80)),
});
const Backup = z.object({
  format: z.literal("hearth-export"), version: z.literal(1),
  household: z.object({ name: text(80), currency: cur, locale: text(20), timeZone: text(60) }),
  categories: z.array(z.object({ name: text(80).min(1), emoji: text(16).default("🏷️"), tier: z.enum(["essential", "important", "optional", "future", "income"]) })).max(500).default([]),
  accounts: z.array(Account).max(500), transactions: z.array(Tx).max(500_000),
  bills: z.array(z.object({ name: text(80).min(1), kind: z.enum(["bill", "emi", "subscription", "rent", "other"]), amountMinor: money.positive(), estimate: z.boolean().optional(), frequency: z.enum(["once", "weekly", "fortnightly", "monthly", "quarterly", "yearly"]), startDate: date, endDate: opt(date), remindDays: z.number().int().min(0).max(30).optional(), direction: z.enum(["out", "in"]).default("out"), active: z.boolean().optional(), notes: opt(text(1000)) })).max(2000).default([]),
  budgets: z.array(z.object({ category: text(80), amountMinor: money.positive(), rollover: z.union([z.boolean(), z.number()]).optional() })).max(500).default([]),
  goals: z.array(z.object({ name: text(80).min(1), kind: z.enum(["goal", "sinking_fund", "emergency"]), targetMinor: opt(money.positive()), targetDate: opt(date), startDate: opt(date), repeat: z.enum(["none", "quarterly", "half_yearly", "yearly"]).optional(), targetMonths: opt(z.number().int().min(1).max(24)), essentialsOverrideMinor: opt(money.positive()), archived: z.boolean().optional(), notes: opt(text(1000)), visibility: z.enum(["household", "private"]).default("household"),
    contributions: z.array(z.object({ date, amountMinor: money.refine((n) => n !== 0), note: opt(text(300)) })).max(20000).default([]) })).max(500).default([]),
  debts: z.array(z.object({ name: text(80).min(1), kind: z.enum(["home_loan", "car_loan", "personal_loan", "education_loan", "credit_card", "other"]), lender: opt(text(80)), balanceMinor: money.nonnegative(), balanceAsOf: date, yearlyRatePercent: z.number().min(0).max(100), monthlyPaymentMinor: money.nonnegative(), dueDay: opt(z.number().int().min(1).max(31)), archived: z.boolean().optional(), notes: opt(text(1000)),
    balanceHistory: z.array(z.object({ date, balanceMinor: money.nonnegative() })).max(5000).default([]) })).max(500).default([]),
  reviewNotes: z.array(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), kind: z.enum(["went_well", "change", "decision"]), body: text(500).min(1) })).max(5000).default([]),
});
export type BackupFile = z.infer<typeof Backup>;

export interface RestorePlan {
  householdName: string; currency: string;
  counts: { accounts: number; transactions: number; categories: number; bills: number; budgets: number; goals: number; debts: number; notes: number };
  skipped: string[]; warnings: string[];
}

/** Reads and checks a backup. Throws a RestoreError with a plain message when the file is not a usable Hearth backup. */
export function parseBackup(raw: string): BackupFile {
  if (raw.length > MAX_BACKUP_BYTES) throw new RestoreError("That file is too large to be a Hearth backup.");
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new RestoreError("That file is not a Hearth backup. It could not be read as JSON."); }
  if (typeof json !== "object" || json === null || (json as { format?: unknown }).format !== "hearth-export") throw new RestoreError("That file is not a Hearth backup. Use the file from Your data, Download everything.");
  const r = Backup.safeParse(json);
  if (!r.success) { const i = r.error.issues[0]; throw new RestoreError(`This backup has a problem at ${i.path.join(" > ") || "the top"}: ${i.message}. Nothing was restored.`); }
  return r.data;
}

function plan(b: BackupFile): { plan: RestorePlan; accounts: BackupFile["accounts"]; txs: BackupFile["transactions"] } {
  const skipped: string[] = [], warnings: string[] = [];
  const real = b.accounts.filter((a) => !a.simulated);
  if (real.length < b.accounts.length) skipped.push(`${b.accounts.length - real.length} sample (simulated) account(s) and their entries were left out, so demo data never becomes real data.`);
  const ids = new Set(real.map((a) => a.id)), byId = new Map(real.map((a) => [a.id, a]));
  let txs = b.transactions.filter((t) => ids.has(t.accountId));
  const simIds = new Set(b.accounts.filter((a) => a.simulated).map((a) => a.id));
  const orphan = b.transactions.filter((t) => !ids.has(t.accountId) && !simIds.has(t.accountId)).length;
  if (orphan > 0) skipped.push(`${orphan} entr${orphan === 1 ? "y" : "ies"} belonged to an account that is not in the file.`);
  const bad = txs.filter((t) => t.currency !== byId.get(t.accountId)!.currency);
  if (bad.length) throw new RestoreError("Some entries use a different currency from their account, so this file cannot be restored safely. Nothing was restored.");
  txs = txs.filter((t) => t.currency === byId.get(t.accountId)!.currency);
  if (b.accounts.some((a) => a.currency !== b.household.currency)) warnings.push("Some accounts use a currency other than the household currency. They are restored as they are and kept out of combined totals.");
  return { accounts: real, txs, plan: { householdName: b.household.name, currency: b.household.currency, skipped, warnings, counts: { accounts: real.length, transactions: txs.length, categories: b.categories.length, bills: b.bills.length, budgets: b.budgets.length, goals: b.goals.length, debts: b.debts.length, notes: b.reviewNotes.length } } };
}

function isEmpty(ctx: Ctx) {
  const d = db(), h = ctx.household.id;
  return !["accounts", "bills", "goals", "debts", "budgets"].some((t) => d.prepare(`SELECT 1 FROM ${t} WHERE household_id=? LIMIT 1`).get(h));
}

function guard(ctx: Ctx) {
  if (!canManageHousehold(ctx.role)) throw new RestoreError("Only an adult in the household can restore a backup.");
  if (ctx.household.is_demo === 1) throw new RestoreError("This is a sample household. Create your own household before restoring a backup.");
  if (!isEmpty(ctx)) throw new RestoreError("Restoring only works into an empty household, so nothing gets mixed up or doubled. Create a new household (or delete this one from Your data) and restore there.");
}

/** What would be restored, without changing anything. */
export function previewRestore(ctx: Ctx, raw: string): RestorePlan { guard(ctx); return plan(parseBackup(raw)).plan; }

/** Rebuilds a backup in an empty household. Everything restored starts private to the person restoring, who can share it again. One transaction: all or nothing. */
export function restoreBackup(ctx: Ctx, raw: string): RestorePlan {
  guard(ctx);
  const b = parseBackup(raw), { plan: p, accounts, txs } = plan(b);
  const d = db(), h = ctx.household.id, me = ctx.memberId, now = nowIso(), today = todayIn(b.household.timeZone || ctx.household.time_zone);
  tx(d, () => {
    d.prepare("UPDATE households SET currency=?, locale=?, time_zone=? WHERE id=?").run(b.household.currency, b.household.locale, b.household.timeZone, h);
    const catId = new Map<string, string>();
    for (const c of d.prepare("SELECT id,name FROM categories WHERE household_id=?").all(h) as { id: string; name: string }[]) catId.set(c.name, c.id);
    const addCat = (name: string, emoji: string, tier: string) => { if (catId.has(name)) return; const id = newId(); d.prepare("INSERT INTO categories(id,household_id,name,emoji,tier) VALUES (?,?,?,?,?)").run(id, h, name, emoji, tier); catId.set(name, id); };
    for (const c of b.categories) addCat(c.name, c.emoji, c.tier);
    const used = [...new Set([...txs.map((t) => t.category), ...b.budgets.map((x) => x.category)].filter((x): x is string => !!x))];
    for (const name of used) addCat(name, "🏷️", "optional");

    // Account: opening balance is chosen so that opening + restored entries equals the backed-up balance.
    const acctId = new Map<string, string>(), sums = new Map<string, number>(), first = new Map<string, string>();
    for (const t of txs) { sums.set(t.accountId, (sums.get(t.accountId) ?? 0) + t.amountMinor); if (!first.has(t.accountId) || t.date < first.get(t.accountId)!) first.set(t.accountId, t.date); }
    for (const a of accounts) {
      const id = newId(); acctId.set(a.id, id);
      d.prepare("INSERT INTO accounts(id,household_id,owner_member_id,name,kind,currency,opening_balance_minor,opening_date,visibility,archived,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
        .run(id, h, me, a.name.trim(), a.kind, a.currency, a.balanceMinor - (sums.get(a.id) ?? 0), first.get(a.id) ?? today, "private", a.archived ? 1 : 0, now);
    }
    const groups = new Map<string, string>(), ins = d.prepare("INSERT INTO transactions(id,household_id,account_id,payer_member_id,kind,amount_minor,currency,date,description,category_id,scope,notes,transfer_group_id,source,verification,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    const gCount = new Map<string, number>(); for (const t of txs) if (t.transferGroupId) gCount.set(t.transferGroupId, (gCount.get(t.transferGroupId) ?? 0) + 1);
    for (const t of txs) {
      let g: string | null = null;
      if (t.transferGroupId && gCount.get(t.transferGroupId) === 2) { g = groups.get(t.transferGroupId) ?? newId(); groups.set(t.transferGroupId, g); }
      ins.run(newId(), h, acctId.get(t.accountId)!, me, t.kind, t.amountMinor, t.currency, t.date, t.description, t.category ? catId.get(t.category) ?? null : null, t.scope, t.notes, g, t.source, t.verification, me, now, now);
    }
    for (const x of b.bills) d.prepare("INSERT INTO bills(id,household_id,created_by,name,kind,amount_minor,amount_is_estimate,currency,frequency,start_date,end_date,remind_days,visibility,active,notes,direction,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(newId(), h, me, x.name, x.kind, x.amountMinor, x.estimate ? 1 : 0, b.household.currency, x.frequency, x.startDate, x.endDate, x.remindDays ?? 3, "private", x.active === false ? 0 : 1, x.notes, x.direction, now, now);
    for (const x of b.budgets) { const c = catId.get(x.category); if (c) d.prepare("INSERT OR IGNORE INTO budgets(id,household_id,category_id,amount_minor,rollover,start_month,created_by,updated_at) VALUES (?,?,?,?,?,?,?,?)").run(newId(), h, c, x.amountMinor, x.rollover ? 1 : 0, today.slice(0, 7), me, now); }
    for (const g of b.goals) {
      const id = newId(), start = g.startDate ?? g.contributions.map((c) => c.date).sort()[0] ?? today;
      d.prepare("INSERT INTO goals(id,household_id,created_by,name,kind,currency,target_minor,target_date,start_date,repeat,target_months,essentials_override_minor,visibility,archived,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(id, h, me, g.name, g.kind, b.household.currency, g.kind === "emergency" ? null : g.targetMinor, g.targetDate, start, g.repeat ?? "none", g.kind === "emergency" ? g.targetMonths ?? 6 : g.targetMonths, g.essentialsOverrideMinor, g.visibility, g.archived ? 1 : 0, g.notes, now, now);
      for (const c of g.contributions) d.prepare("INSERT INTO goal_contributions(id,goal_id,member_id,date,amount_minor,note,created_at) VALUES (?,?,?,?,?,?,?)").run(newId(), id, me, c.date, c.amountMinor, c.note, now);
    }
    for (const x of b.debts) {
      const id = newId();
      d.prepare("INSERT INTO debts(id,household_id,created_by,name,kind,lender,balance_minor,balance_as_of,rate_bp,payment_minor,due_day,visibility,archived,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(id, h, me, x.name, x.kind, x.lender, x.balanceMinor, x.balanceAsOf, Math.round(x.yearlyRatePercent * 100), x.monthlyPaymentMinor, x.dueDay, "household", x.archived ? 1 : 0, x.notes, now, now);
      for (const l of x.balanceHistory) d.prepare("INSERT INTO debt_balance_log(id,debt_id,member_id,date,balance_minor,created_at) VALUES (?,?,?,?,?,?)").run(newId(), id, me, l.date, l.balanceMinor, now);
    }
    for (const n of b.reviewNotes) d.prepare("INSERT INTO review_notes(id,household_id,member_id,month,kind,body,created_at) VALUES (?,?,?,?,?,?,?)").run(newId(), h, me, n.month, n.kind, n.body, now);
    audit({ householdId: h, userId: ctx.userId, action: "data.restored", detail: `${p.counts.accounts} accounts, ${p.counts.transactions} entries` });
  });
  return p;
}
