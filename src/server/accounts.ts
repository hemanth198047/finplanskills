import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { accessLevel, atLeast } from "@/domain/visibility";
import { defaultVisibility } from "./households.ts";
import type { Ctx } from "./context.ts";
import type { AccessLevel, AccountKind, Visibility } from "@/domain/types";

export class NotFoundError extends Error { constructor(what = "That item") { super(`${what} was not found.`); } }
export class ForbiddenError extends Error {}

interface AccountRow {
  id: string; household_id: string; owner_member_id: string; name: string; kind: AccountKind; currency: string;
  opening_balance_minor: number; opening_date: string; visibility: Visibility; source: "user_entered" | "imported";
  connection_id: string | null; simulated: number; balance_confirmed_at: string | null; archived: number; created_at: string;
  txn_sum: number; owner_name: string;
}
export interface AccountView extends Omit<AccountRow, "txn_sum"> {
  level: AccessLevel;
  balance_minor: number;
  /** true when the viewer only gets totals: name and owner are hidden */
  redacted: boolean;
}

/** Every read of accounts goes through here, so the visibility rules are applied in exactly one place. */
export function listAccounts(ctx: Ctx, opts: { includeArchived?: boolean } = {}): AccountView[] {
  const rows = db().prepare(
    `SELECT a.*, m.display_name owner_name, COALESCE((SELECT SUM(amount_minor) FROM transactions t WHERE t.account_id=a.id),0) txn_sum
     FROM accounts a JOIN members m ON m.id=a.owner_member_id WHERE a.household_id=? ${opts.includeArchived ? "" : "AND a.archived=0"} ORDER BY a.created_at`,
  ).all(ctx.household.id) as unknown as AccountRow[];
  const grants = db().prepare(
    "SELECT g.account_id, g.level FROM account_grants g JOIN accounts a ON a.id=g.account_id WHERE g.member_id=? AND a.household_id=?",
  ).all(ctx.memberId, ctx.household.id) as { account_id: string; level: "totals" | "details" | "edit" }[];
  const gmap = new Map(grants.map((g) => [g.account_id, g.level]));
  const out: AccountView[] = [];
  for (const r of rows) {
    const level = accessLevel({ viewerMemberId: ctx.memberId, viewerRole: ctx.role, ownerMemberId: r.owner_member_id, visibility: r.visibility, grant: gmap.get(r.id) ?? null });
    if (level === "none") continue;
    const { txn_sum, ...rest } = r;
    const redacted = level === "totals";
    out.push({
      ...rest, level, redacted,
      name: redacted ? "Another member's account" : r.name,
      owner_name: redacted ? "" : r.owner_name,
      balance_minor: r.opening_balance_minor + txn_sum,
    });
  }
  return out;
}

/** Throws NotFoundError (never "forbidden") when the viewer has no access, so existence is not leaked. */
export function getAccount(ctx: Ctx, id: string, need: AccessLevel = "details"): AccountView {
  const a = listAccounts(ctx, { includeArchived: true }).find((x) => x.id === id);
  if (!a || !atLeast(a.level, "totals")) throw new NotFoundError("That account");
  if (!atLeast(a.level, need)) throw new ForbiddenError("You do not have permission to do that with this account.");
  return a;
}

export interface NewAccount { name: string; kind: AccountKind; currency: string; openingBalanceMinor: number; openingDate: string; visibility?: Visibility }
export function createAccount(ctx: Ctx, i: NewAccount) {
  const id = newId();
  const vis = i.visibility ?? defaultVisibility(ctx.household.sharing_style);
  db().prepare(
    `INSERT INTO accounts(id,household_id,owner_member_id,name,kind,currency,opening_balance_minor,opening_date,visibility,balance_confirmed_at,created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, ctx.household.id, ctx.memberId, i.name.trim(), i.kind, i.currency, i.openingBalanceMinor, i.openingDate, vis, nowIso(), nowIso());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "account.created", targetType: "account", targetId: id, detail: `${i.kind}, ${vis}` });
  return id;
}

export function updateAccountSharing(ctx: Ctx, id: string, visibility: Visibility, grants: { memberId: string; level: "totals" | "details" | "edit" }[]) {
  const a = getAccount(ctx, id, "owner"); // only the owner changes who sees an account
  const d = db();
  tx(d, () => {
    d.prepare("UPDATE accounts SET visibility=? WHERE id=?").run(visibility, a.id);
    d.prepare("DELETE FROM account_grants WHERE account_id=?").run(a.id);
    if (visibility !== "private") {
      const valid = new Set((d.prepare("SELECT id FROM members WHERE household_id=?").all(ctx.household.id) as { id: string }[]).map((m) => m.id));
      const ins = d.prepare("INSERT INTO account_grants(account_id,member_id,level) VALUES (?,?,?)");
      for (const g of grants) if (valid.has(g.memberId) && g.memberId !== ctx.memberId) ins.run(a.id, g.memberId, g.level);
    }
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "account.sharing_changed", targetType: "account", targetId: a.id, detail: visibility });
}

export function listGrants(ctx: Ctx, accountId: string) {
  getAccount(ctx, accountId, "owner");
  return db().prepare("SELECT member_id, level FROM account_grants WHERE account_id=?").all(accountId) as { member_id: string; level: "totals" | "details" | "edit" }[];
}

export function renameAccount(ctx: Ctx, id: string, name: string) {
  const a = getAccount(ctx, id, "owner");
  db().prepare("UPDATE accounts SET name=? WHERE id=?").run(name.trim(), a.id);
}

/** "My balance today is X": adjusts the opening balance so the computed balance matches, and records that a person confirmed it. */
export function setCurrentBalance(ctx: Ctx, id: string, balanceMinor: number) {
  const a = getAccount(ctx, id, "edit");
  const newOpening = a.opening_balance_minor + (balanceMinor - a.balance_minor);
  db().prepare("UPDATE accounts SET opening_balance_minor=?, balance_confirmed_at=? WHERE id=?").run(newOpening, nowIso(), a.id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "account.balance_confirmed", targetType: "account", targetId: a.id });
}
export function confirmBalance(ctx: Ctx, id: string) {
  const a = getAccount(ctx, id, "edit");
  db().prepare("UPDATE accounts SET balance_confirmed_at=? WHERE id=?").run(nowIso(), a.id);
}

export function archiveAccount(ctx: Ctx, id: string, archived: boolean) {
  const a = getAccount(ctx, id, "owner");
  db().prepare("UPDATE accounts SET archived=? WHERE id=?").run(archived ? 1 : 0, a.id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: archived ? "account.archived" : "account.restored", targetType: "account", targetId: a.id });
}

/** Permanently deletes the account and every transaction in it. */
export function deleteAccount(ctx: Ctx, id: string) {
  const a = getAccount(ctx, id, "owner");
  const d = db();
  tx(d, () => {
    // Remove the other leg of any transfer so no orphan half-transfer is left behind.
    const groups = d.prepare("SELECT DISTINCT transfer_group_id g FROM transactions WHERE account_id=? AND transfer_group_id IS NOT NULL").all(a.id) as { g: string }[];
    for (const { g } of groups) d.prepare("DELETE FROM transactions WHERE transfer_group_id=?").run(g);
    d.prepare("DELETE FROM accounts WHERE id=?").run(a.id);
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "account.deleted", targetType: "account", targetId: id });
}
