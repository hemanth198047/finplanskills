import { db, nowIso } from "./db.ts";
import { audit } from "./audit.ts";
import { verifyPassword } from "./auth.ts";
import { listAccounts } from "./accounts.ts";
import { listTransactions } from "./transactions.ts";
import { listMembers } from "./households.ts";
import { listBills } from "./bills.ts";
import { listGoals } from "./goals.ts";
import { listDebts } from "./debts.ts";
import { csvRow } from "./reports.ts";
import { atLeast } from "@/domain/visibility";
import { currencyExponent, minorToMajor } from "@/domain/money";
import type { Ctx } from "./context.ts";

export class DataError extends Error {}

/** Everything this person is allowed to see, in a plain, documented JSON shape. No passwords, session tokens or provider keys. */
export function exportData(ctx: Ctx) {
  const d = db();
  const accts = listAccounts(ctx, { includeArchived: true });
  const detail = accts.filter((a) => atLeast(a.level, "details") && !a.redacted);
  const txs = listTransactions(ctx, { limit: 1_000_000 });
  const goals = [...listGoals(ctx, {}), ...listGoals(ctx, { archived: true })];
  const debts = [...listDebts(ctx), ...listDebts(ctx, { archived: true })];
  return {
    format: "hearth-export", version: 1, exportedAt: nowIso(),
    note: "This file holds what you can see in Hearth. Accounts shared with you as totals only, and anything private to someone else, are not included. Amounts are in minor units (for example paise), money in is positive and money out is negative.",
    household: { name: ctx.household.name, currency: ctx.household.currency, locale: ctx.household.locale, timeZone: ctx.household.time_zone },
    you: { name: ctx.userName, email: ctx.email, role: ctx.role },
    members: listMembers(ctx).map((m) => ({ name: m.display_name, role: m.role })),
    categories: d.prepare("SELECT name, emoji, tier FROM categories WHERE household_id=?").all(ctx.household.id),
    accounts: detail.map((a) => ({ id: a.id, name: a.name, kind: a.kind, currency: a.currency, balanceMinor: a.balance_minor, balanceSource: a.source, simulated: !!a.simulated, archived: !!a.archived })),
    transactions: txs.map((t) => ({ id: t.id, accountId: t.account_id, date: t.date, kind: t.kind, amountMinor: t.amount_minor, currency: t.currency, description: t.description, category: t.category_name, scope: t.scope, notes: t.notes, source: t.source, verification: t.verification, transferGroupId: t.transfer_group_id })),
    bills: listBills(ctx).map((b) => ({ name: b.name, kind: b.kind, amountMinor: b.amount_minor, estimate: !!b.amount_is_estimate, frequency: b.frequency, startDate: b.start_date, endDate: b.end_date, remindDays: b.remind_days, direction: b.direction, active: !!b.active, notes: b.notes })),
    budgets: (d.prepare("SELECT c.name category, b.amount_minor amountMinor, b.rollover FROM budgets b JOIN categories c ON c.id=b.category_id WHERE b.household_id=?").all(ctx.household.id)),
    goals: goals.map((g) => ({ name: g.name, kind: g.kind, savedMinor: g.saved_minor, targetMinor: g.target_minor, targetDate: g.target_date, startDate: g.start_date, repeat: g.repeat, targetMonths: g.target_months, essentialsOverrideMinor: g.essentials_override_minor, archived: !!g.archived, notes: g.notes, visibility: g.visibility,
      contributions: d.prepare("SELECT date, amount_minor amountMinor, note FROM goal_contributions WHERE goal_id=? ORDER BY date").all(g.id) })),
    debts: debts.map((x) => ({ name: x.name, kind: x.kind, lender: x.lender, balanceMinor: x.balance_minor, balanceAsOf: x.balance_as_of, yearlyRatePercent: x.rate_bp / 100, monthlyPaymentMinor: x.payment_minor, dueDay: x.due_day, archived: !!x.archived, notes: x.notes,
      balanceHistory: d.prepare("SELECT date, balance_minor balanceMinor FROM debt_balance_log WHERE debt_id=? ORDER BY date").all(x.id) })),
    reviewNotes: d.prepare("SELECT month, kind, body FROM review_notes WHERE household_id=? ORDER BY month, created_at").all(ctx.household.id),
  };
}

export function transactionsCsv(ctx: Ctx): string {
  const rows = listTransactions(ctx, { limit: 1_000_000 });
  const head = csvRow(["Date", "Account", "Kind", "Amount", "Currency", "Description", "Category", "Scope", "Notes", "Source", "Confirmed"]);
  return [head, ...rows.map((t) => csvRow([t.date, t.account_name, t.kind, minorToMajor(t.amount_minor, t.currency).toFixed(currencyExponent(t.currency)), t.currency, t.description, t.category_name, t.scope, t.notes, t.source, t.verification]))].join("\r\n") + "\r\n";
}

const ACTION_TEXT: Record<string, string> = {
  "user.signed_in": "Someone signed in", "user.signed_up": "An account was created", "household.created": "The household was created",
  "member.added": "A member was added", "member.removed": "A member was removed", "member.role_changed": "A member's role changed",
  "account.created": "An account was added", "account.sharing_changed": "An account's sharing changed", "account.deleted": "An account was deleted",
  "import.committed": "A statement import was saved", "import.undone": "A statement import was undone",
  "connection.created": "A connection was set up", "connection.revoked": "A connection was stopped", "connection.synced": "A connection synced",
  "debt.created": "A loan or debt was added", "debt.balance": "A loan balance was updated", "goal.created": "A goal was added", "comment.added": "A comment was added",
  "data.exported": "Data was downloaded", "data.restored": "A backup was restored", "rule.created": "A categorising rule was added", "rule.applied": "Rules were applied to existing entries", "email.requested": "Reminder emails were requested", "email.confirmed": "Reminder emails were confirmed", "transfer.linked": "Two entries were linked as a transfer", "transfer.unlinked": "A transfer was unlinked", "account.self_deleted": "A person deleted their sign-in account",
};
/** What happened and when. Never what was in it. Only the owner sees the household's log. */
export function activityLog(ctx: Ctx, limit = 100) {
  if (ctx.role !== "owner") throw new DataError("Only the household owner can see the activity log.");
  return (db().prepare("SELECT at, action, actor_user_id FROM audit_events WHERE household_id=? ORDER BY id DESC LIMIT ?").all(ctx.household.id, limit) as { at: string; action: string; actor_user_id: string | null }[])
    .map((e) => ({ at: e.at, text: ACTION_TEXT[e.action] ?? e.action.replace(/[._]/g, " "), mine: e.actor_user_id === ctx.userId }));
}

function checkPassword(ctx: Ctx, password: string) {
  const u = db().prepare("SELECT password_hash FROM users WHERE id=?").get(ctx.userId) as { password_hash: string } | undefined;
  if (!u || !verifyPassword(password, u.password_hash)) throw new DataError("That password is not right.");
}

/** Deletes every row that belongs to the household, then the household. Foreign keys cascade. */
export function deleteHousehold(ctx: Ctx, password: string, typedName: string) {
  if (ctx.role !== "owner") throw new DataError("Only the household owner can delete the household.");
  if (typedName.trim() !== ctx.household.name) throw new DataError("Type the household name exactly to confirm.");
  checkPassword(ctx, password);
  const d = db(), id = ctx.household.id;
  d.prepare("DELETE FROM households WHERE id=?").run(id);
  d.prepare("DELETE FROM audit_events WHERE household_id=?").run(id); // the log of this household goes with it
  audit({ householdId: null, userId: null, action: "household.deleted", detail: "A household and all its data were deleted" });
}

/** Removes the person's sign-in and the member records, accounts and entries they own. If they are the owner of a household with other people in it, they must delete or hand over the household first. */
export function deleteMyAccount(ctx: Ctx, password: string, typed: string) {
  if (typed.trim().toLowerCase() !== "delete") throw new DataError("Type DELETE to confirm.");
  checkPassword(ctx, password);
  const d = db();
  if (ctx.role === "owner") {
    const others = (d.prepare("SELECT COUNT(*) c FROM members WHERE household_id=? AND id<>?").get(ctx.household.id, ctx.memberId) as { c: number }).c;
    if (others > 0) throw new DataError("You are the owner and other people share this household. Delete the whole household instead, or remove the other members first.");
    d.prepare("DELETE FROM households WHERE id=?").run(ctx.household.id);
    d.prepare("DELETE FROM audit_events WHERE household_id=?").run(ctx.household.id);
  } else {
    d.prepare("DELETE FROM members WHERE id=?").run(ctx.memberId);
  }
  d.prepare("DELETE FROM sessions WHERE user_id=?").run(ctx.userId);
  d.prepare("DELETE FROM users WHERE id=?").run(ctx.userId);
  audit({ householdId: null, userId: null, action: "account.self_deleted", detail: "A person deleted their account" });
}
export function recordExport(ctx: Ctx, what: string) { audit({ householdId: ctx.household.id, userId: ctx.userId, action: "data.exported", detail: what }); }
