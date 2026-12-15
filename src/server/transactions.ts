import { categoryFor } from "./rules.ts";
import { db, newId, nowIso, tx } from "./db.ts";
import { purgeComments } from "./comment-purge.ts";
import { audit } from "./audit.ts";
import { listAccounts, getAccount, NotFoundError, ForbiddenError } from "./accounts.ts";
import { atLeast } from "@/domain/visibility";
import { findPossibleDuplicates } from "@/domain/duplicates";
import type { Ctx } from "./context.ts";
import type { TxKind, Scope } from "@/domain/types";

export interface TxView {
  id: string; account_id: string; account_name: string; payer_member_id: string | null; payer_name: string | null;
  kind: TxKind; amount_minor: number; currency: string; date: string; description: string; description_original: string | null;
  category_id: string | null; category_name: string | null; category_emoji: string | null;
  scope: Scope; notes: string | null; counterparty: string | null; transfer_group_id: string | null;
  source: "user_entered" | "imported" | "inferred"; verification: "confirmed" | "unconfirmed"; pending: number; editable: boolean;
}

export interface TxFilter { start?: string; end?: string; accountId?: string; categoryId?: string; memberId?: string; q?: string; kind?: TxKind; limit?: number; offset?: number }

/** Only rows from accounts where the viewer has "details" access or better. Totals-only accounts never expose rows. */
export function listTransactions(ctx: Ctx, f: TxFilter = {}): TxView[] {
  const accts = listAccounts(ctx, { includeArchived: true }).filter((a) => atLeast(a.level, "details"));
  if (accts.length === 0) return [];
  const byId = new Map(accts.map((a) => [a.id, a]));
  const ids = f.accountId ? accts.filter((a) => a.id === f.accountId).map((a) => a.id) : accts.map((a) => a.id);
  if (ids.length === 0) return [];
  const where: string[] = [`t.household_id = ?`, `t.account_id IN (${ids.map(() => "?").join(",")})`];
  const args: unknown[] = [ctx.household.id, ...ids];
  if (f.start) { where.push("t.date >= ?"); args.push(f.start); }
  if (f.end) { where.push("t.date <= ?"); args.push(f.end); }
  if (f.categoryId === "none") where.push("t.category_id IS NULL AND t.kind IN ('expense','income')");
  else if (f.categoryId) { where.push("t.category_id = ?"); args.push(f.categoryId); }
  if (f.memberId) { where.push("t.payer_member_id = ?"); args.push(f.memberId); }
  if (f.kind) { where.push("t.kind = ?"); args.push(f.kind); }
  if (f.q) { where.push("(t.description LIKE ? ESCAPE '\\' OR t.notes LIKE ? ESCAPE '\\' OR t.merchant LIKE ? ESCAPE '\\')"); const p = `%${f.q.replace(/[\\%_]/g, "\\$&")}%`; args.push(p, p, p); }
  const rows = db().prepare(
    `SELECT t.*, c.name category_name, c.emoji category_emoji, pm.display_name payer_name
     FROM transactions t LEFT JOIN categories c ON c.id=t.category_id LEFT JOIN members pm ON pm.id=t.payer_member_id
     WHERE ${where.join(" AND ")} ORDER BY t.date DESC, t.created_at DESC LIMIT ? OFFSET ?`,
  ).all(...(args as any[]), f.limit ?? 200, f.offset ?? 0) as any[];
  return rows.map((r) => ({ ...r, account_name: byId.get(r.account_id)!.name, editable: atLeast(byId.get(r.account_id)!.level, "edit") }));
}

export function listCategories(ctx: Ctx) {
  return db().prepare("SELECT id, name, emoji, tier FROM categories WHERE household_id=? AND archived=0 ORDER BY CASE tier WHEN 'income' THEN 9 ELSE 0 END, name")
    .all(ctx.household.id) as { id: string; name: string; emoji: string; tier: string }[];
}
function assertCategory(ctx: Ctx, id: string | null) {
  if (!id) return;
  if (!db().prepare("SELECT 1 FROM categories WHERE id=? AND household_id=?").get(id, ctx.household.id)) throw new NotFoundError("That category");
}
function assertMember(ctx: Ctx, id: string | null) {
  if (!id) return;
  if (!db().prepare("SELECT 1 FROM members WHERE id=? AND household_id=?").get(id, ctx.household.id)) throw new NotFoundError("That person");
}

const signFor = (kind: TxKind, direction?: "in" | "out"): 1 | -1 => {
  switch (kind) {
    case "income": case "refund": case "borrow": return 1;
    case "expense": case "lend": return -1;
    case "repay": return direction === "in" ? 1 : -1;
    case "transfer": throw new Error("Use createTransfer for transfers.");
  }
};

export interface NewTx {
  accountId: string; kind: Exclude<TxKind, "transfer">; direction?: "in" | "out";
  amountMinor: number; // magnitude, > 0
  date: string; description: string; categoryId?: string | null; payerMemberId?: string | null;
  scope: Scope; notes?: string | null; counterparty?: string | null; skipRules?: boolean;
}

export function createTransaction(ctx: Ctx, i: NewTx): string {
  if (!(i.amountMinor > 0)) throw new Error("Enter an amount greater than zero.");
  const a = getAccount(ctx, i.accountId, "edit");
  assertCategory(ctx, i.categoryId ?? null);
  assertMember(ctx, i.payerMemberId ?? null);
  // No category chosen: let a saved rule file it. A category the person chose is never overridden.
  let categoryId = i.categoryId ?? null;
  if (!categoryId && (i.kind === "income" || i.kind === "expense") && !i.skipRules) categoryId = categoryFor(ctx.household.id, i.description, signFor(i.kind, i.direction) * i.amountMinor);
  const id = newId(), now = nowIso();
  db().prepare(
    `INSERT INTO transactions(id,household_id,account_id,payer_member_id,kind,amount_minor,currency,date,description,category_id,scope,notes,counterparty,source,verification,created_by,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'user_entered','confirmed',?,?,?)`,
  ).run(id, ctx.household.id, a.id, i.payerMemberId ?? ctx.memberId, i.kind, signFor(i.kind, i.direction) * i.amountMinor, a.currency, i.date,
    i.description.trim(), categoryId, i.scope, i.notes?.trim() || null, i.counterparty?.trim() || null, ctx.memberId, now, now);
  return id;
}

export function createTransfer(ctx: Ctx, i: { fromAccountId: string; toAccountId: string; amountMinor: number; date: string; notes?: string }): string {
  if (!(i.amountMinor > 0)) throw new Error("Enter an amount greater than zero.");
  if (i.fromAccountId === i.toAccountId) throw new Error("Pick two different accounts.");
  const from = getAccount(ctx, i.fromAccountId, "edit");
  const to = getAccount(ctx, i.toAccountId, "edit");
  if (from.currency !== to.currency) throw new Error("Transfers between accounts in different currencies are not supported yet. Record each side as its own entry for now.");
  const g = newId(), now = nowIso(), d = db();
  const ins = d.prepare(
    `INSERT INTO transactions(id,household_id,account_id,payer_member_id,kind,amount_minor,currency,date,description,scope,notes,transfer_group_id,source,verification,created_by,created_at,updated_at)
     VALUES (?,?,?,?, 'transfer',?,?,?,?,'personal',?,?, 'user_entered','confirmed',?,?,?)`,
  );
  tx(d, () => {
    ins.run(newId(), ctx.household.id, from.id, ctx.memberId, -i.amountMinor, from.currency, i.date, `Transfer to ${to.name}`, i.notes?.trim() || null, g, ctx.memberId, now, now);
    ins.run(newId(), ctx.household.id, to.id, ctx.memberId, i.amountMinor, to.currency, i.date, `Transfer from ${from.name}`, i.notes?.trim() || null, g, ctx.memberId, now, now);
  });
  return g;
}

function getTxRow(ctx: Ctx, id: string) {
  const r = db().prepare("SELECT * FROM transactions WHERE id=? AND household_id=?").get(id, ctx.household.id) as any;
  if (!r) throw new NotFoundError("That transaction");
  getAccount(ctx, r.account_id, "details"); // hides rows the viewer cannot see
  return r;
}

export interface TxPatch { description?: string; categoryId?: string | null; scope?: Scope; notes?: string | null; date?: string; amountMinor?: number; payerMemberId?: string | null }
export function updateTransaction(ctx: Ctx, id: string, p: TxPatch) {
  const r = getTxRow(ctx, id);
  getAccount(ctx, r.account_id, "edit");
  assertCategory(ctx, p.categoryId ?? null);
  assertMember(ctx, p.payerMemberId ?? null);
  const sets: string[] = [], args: unknown[] = [];
  const set = (c: string, v: unknown) => { sets.push(`${c}=?`); args.push(v); };
  if (p.description !== undefined) set("description", p.description.trim());
  if (p.categoryId !== undefined) set("category_id", p.categoryId);
  if (p.scope) set("scope", p.scope);
  if (p.notes !== undefined) set("notes", p.notes?.trim() || null);
  if (p.payerMemberId !== undefined) set("payer_member_id", p.payerMemberId);
  if (p.date) { if (r.transfer_group_id) throw new Error("Change the date of a transfer by deleting it and entering it again."); set("date", p.date); }
  if (p.amountMinor !== undefined) {
    if (r.transfer_group_id) throw new Error("Change the amount of a transfer by deleting it and entering it again.");
    if (!(p.amountMinor > 0)) throw new Error("Enter an amount greater than zero.");
    set("amount_minor", Math.sign(r.amount_minor) * p.amountMinor);
  }
  if (!sets.length) return;
  set("updated_at", nowIso());
  db().prepare(`UPDATE transactions SET ${sets.join(",")} WHERE id=?`).run(...(args as any[]), id);
}

export function deleteTransaction(ctx: Ctx, id: string) {
  const r = getTxRow(ctx, id);
  getAccount(ctx, r.account_id, "edit");
  const d = db();
  if (r.transfer_group_id) {
    const legs = d.prepare("SELECT account_id FROM transactions WHERE transfer_group_id=?").all(r.transfer_group_id) as { account_id: string }[];
    for (const l of legs) {
      try { getAccount(ctx, l.account_id, "edit"); } catch { throw new ForbiddenError("This transfer touches an account you cannot edit, so it cannot be deleted."); }
    }
    d.prepare("DELETE FROM transactions WHERE transfer_group_id=?").run(r.transfer_group_id);
  } else d.prepare("DELETE FROM transactions WHERE id=?").run(id);
  purgeComments("transaction", id);
}

export function duplicateWarnings(ctx: Ctx, c: { accountId: string; kind: TxKind; amountMinor: number; direction?: "in" | "out"; date: string; description: string }) {
  getAccount(ctx, c.accountId, "details");
  const signed = c.kind === "transfer" ? -c.amountMinor : signFor(c.kind, c.direction) * c.amountMinor;
  const rows = db().prepare("SELECT id, account_id, amount_minor, date, description FROM transactions WHERE account_id=? AND amount_minor=? AND date BETWEEN date(?, '-1 day') AND date(?, '+1 day')")
    .all(c.accountId, signed, c.date, c.date) as any[];
  return findPossibleDuplicates({ account_id: c.accountId, amount_minor: signed, date: c.date, description: c.description }, rows);
}
