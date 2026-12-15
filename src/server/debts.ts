import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { getAccount, NotFoundError, ForbiddenError } from "./accounts.ts";
import { purgeComments } from "./comment-purge.ts";
import { canManageHousehold, type Ctx } from "./context.ts";
import { isValidISODate, todayIn } from "@/domain/dates";
import { simulate, type DebtInput, type PlanResult, type Strategy } from "@/domain/debt";
import { DEBT_KINDS } from "./debt-labels";

export class DebtError extends Error {}
export type DebtKind = keyof typeof DEBT_KINDS;

export interface DebtRow {
  id: string; household_id: string; created_by: string; name: string; kind: DebtKind; lender: string | null; balance_minor: number; balance_as_of: string;
  rate_bp: number; payment_minor: number; due_day: number | null; account_id: string | null; visibility: "household" | "private"; archived: number; notes: string | null;
  created_at: string; creator_name: string;
}
export interface DebtView extends DebtRow { canEdit: boolean; account_name: string | null }
export interface DebtInputForm {
  name: string; kind: DebtKind; lender: string | null; balanceMinor: number; rateBp: number; paymentMinor: number; dueDay: number | null;
  accountId: string | null; visibility: "household" | "private"; notes: string | null;
}

const canEditRow = (ctx: Ctx, r: Pick<DebtRow, "created_by" | "visibility">) => r.created_by === ctx.memberId || (r.visibility === "household" && canManageHousehold(ctx.role));

function rows(ctx: Ctx, archived: boolean): DebtRow[] {
  return db().prepare(
    `SELECT d.*, m.display_name creator_name FROM debts d JOIN members m ON m.id=d.created_by
     WHERE d.household_id=? AND d.archived=? AND (d.visibility='household' OR d.created_by=?) ORDER BY d.created_at`,
  ).all(ctx.household.id, archived ? 1 : 0, ctx.memberId) as unknown as DebtRow[];
}
function accountName(ctx: Ctx, id: string | null) {
  if (!id) return null;
  try { return getAccount(ctx, id, "details").name; } catch { return null; }
}
const view = (ctx: Ctx, r: DebtRow): DebtView => ({ ...r, canEdit: canEditRow(ctx, r), account_name: accountName(ctx, r.account_id) });

export function listDebts(ctx: Ctx, opts: { archived?: boolean } = {}): DebtView[] { return rows(ctx, !!opts.archived).map((r) => view(ctx, r)); }
export function getDebt(ctx: Ctx, id: string): DebtView {
  const r = [...rows(ctx, false), ...rows(ctx, true)].find((x) => x.id === id);
  if (!r) throw new NotFoundError("That debt");
  return view(ctx, r);
}

function validate(ctx: Ctx, i: DebtInputForm) {
  if (!canManageHousehold(ctx.role)) throw new ForbiddenError("Only adults in the household can add loans and debts.");
  const name = i.name.trim();
  if (!name || name.length > 80) throw new DebtError("Give it a name, up to 80 characters.");
  if (!(i.kind in DEBT_KINDS)) throw new DebtError("Choose what kind of debt this is.");
  if (!Number.isInteger(i.balanceMinor) || i.balanceMinor < 0) throw new DebtError("Enter how much is still owed, zero or more.");
  if (!Number.isInteger(i.rateBp) || i.rateBp < 0 || i.rateBp > 10000) throw new DebtError("Enter a yearly interest rate between 0% and 100%.");
  if (!Number.isInteger(i.paymentMinor) || i.paymentMinor < 0) throw new DebtError("Enter the monthly payment, zero or more.");
  if (i.dueDay !== null && (!Number.isInteger(i.dueDay) || i.dueDay < 1 || i.dueDay > 31)) throw new DebtError("The due day must be between 1 and 31.");
  if (i.visibility !== "household" && i.visibility !== "private") throw new DebtError("Choose who can see this.");
  if (i.accountId) getAccount(ctx, i.accountId, "details");
  return name;
}

export function createDebt(ctx: Ctx, i: DebtInputForm, today = todayIn(ctx.household.time_zone)): string {
  const name = validate(ctx, i);
  const id = newId(), now = nowIso(), d = db();
  tx(d, () => {
    d.prepare(`INSERT INTO debts(id,household_id,created_by,name,kind,lender,balance_minor,balance_as_of,rate_bp,payment_minor,due_day,account_id,visibility,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, ctx.household.id, ctx.memberId, name, i.kind, i.lender?.trim() || null, i.balanceMinor, today, i.rateBp, i.paymentMinor, i.dueDay, i.accountId, i.visibility, i.notes?.trim() || null, now, now);
    d.prepare("INSERT INTO debt_balance_log(id,debt_id,member_id,date,balance_minor,created_at) VALUES (?,?,?,?,?,?)").run(newId(), id, ctx.memberId, today, i.balanceMinor, now);
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "debt.created", targetType: "debt", targetId: id, detail: i.kind });
  return id;
}

export function updateDebt(ctx: Ctx, id: string, i: DebtInputForm) {
  const cur = getDebt(ctx, id);
  if (!cur.canEdit) throw new ForbiddenError("You do not have permission to change this.");
  const name = validate(ctx, i);
  if (i.visibility !== cur.visibility && cur.created_by !== ctx.memberId) throw new DebtError("Only the person who added this can change who can see it.");
  db().prepare("UPDATE debts SET name=?,kind=?,lender=?,rate_bp=?,payment_minor=?,due_day=?,account_id=?,visibility=?,notes=?,updated_at=? WHERE id=?")
    .run(name, i.kind, i.lender?.trim() || null, i.rateBp, i.paymentMinor, i.dueDay, i.accountId, i.visibility, i.notes?.trim() || null, nowIso(), id);
  if (i.balanceMinor !== cur.balance_minor) updateBalance(ctx, id, i.balanceMinor);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "debt.updated", targetType: "debt", targetId: id });
}

/** Records what is owed today. Earlier figures stay in the history. */
export function updateBalance(ctx: Ctx, id: string, balanceMinor: number, today = todayIn(ctx.household.time_zone)) {
  const cur = getDebt(ctx, id);
  if (!cur.canEdit) throw new ForbiddenError("You do not have permission to change this.");
  if (!Number.isInteger(balanceMinor) || balanceMinor < 0) throw new DebtError("Enter how much is still owed, zero or more.");
  tx(db(), () => {
    db().prepare("UPDATE debts SET balance_minor=?, balance_as_of=?, updated_at=? WHERE id=?").run(balanceMinor, today, nowIso(), id);
    db().prepare("INSERT INTO debt_balance_log(id,debt_id,member_id,date,balance_minor,created_at) VALUES (?,?,?,?,?,?)").run(newId(), id, ctx.memberId, today, balanceMinor, nowIso());
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "debt.balance", targetType: "debt", targetId: id });
}

export function balanceHistory(ctx: Ctx, id: string) {
  getDebt(ctx, id);
  return db().prepare("SELECT l.id, l.date, l.balance_minor, m.display_name member_name FROM debt_balance_log l LEFT JOIN members m ON m.id=l.member_id WHERE l.debt_id=? ORDER BY l.date DESC, l.created_at DESC LIMIT 60")
    .all(id) as { id: string; date: string; balance_minor: number; member_name: string | null }[];
}

export function setArchived(ctx: Ctx, id: string, archived: boolean) {
  const cur = getDebt(ctx, id);
  if (!cur.canEdit) throw new ForbiddenError("You do not have permission to change this.");
  db().prepare("UPDATE debts SET archived=?, updated_at=? WHERE id=?").run(archived ? 1 : 0, nowIso(), id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: archived ? "debt.archived" : "debt.restored", targetType: "debt", targetId: id });
}
export function deleteDebt(ctx: Ctx, id: string) {
  const cur = getDebt(ctx, id);
  if (!cur.canEdit) throw new ForbiddenError("You do not have permission to delete this.");
  db().prepare("DELETE FROM debts WHERE id=?").run(id);
  purgeComments("debt", id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "debt.deleted", targetType: "debt", targetId: id });
}

export interface DebtSummary { count: number; totalMinor: number; monthlyMinor: number; stale: number; stuck: string[] }
export function debtSummary(ctx: Ctx, today = todayIn(ctx.household.time_zone)): DebtSummary {
  const list = listDebts(ctx).filter((d) => d.balance_minor > 0);
  const plan = simulate(list.map(toInput), 0, "minimum");
  const old = (d: DebtView) => (Date.parse(today) - Date.parse(d.balance_as_of)) / 86400000 > 45;
  return { count: list.length, totalMinor: list.reduce((a, d) => a + d.balance_minor, 0), monthlyMinor: list.reduce((a, d) => a + d.payment_minor, 0), stale: list.filter(old).length, stuck: plan.stuck };
}
const toInput = (d: DebtView): DebtInput => ({ id: d.id, name: d.name, balanceMinor: d.balance_minor, rateBp: d.rate_bp, paymentMinor: d.payment_minor });

export interface PlanComparison { extraMinor: number; results: Record<Strategy, PlanResult>; debts: DebtView[]; savedInterestMinor: number; monthsSaved: number | null }
/** Compares the regular payments with the two extra-money strategies, using only debts the viewer can see. */
export function comparePlans(ctx: Ctx, extraMinor: number): PlanComparison {
  if (!Number.isInteger(extraMinor) || extraMinor < 0) throw new DebtError("Enter the extra monthly amount as zero or more.");
  const debts = listDebts(ctx).filter((d) => d.balance_minor > 0);
  const inputs = debts.map(toInput);
  const results = { minimum: simulate(inputs, 0, "minimum"), avalanche: simulate(inputs, extraMinor, "avalanche"), snowball: simulate(inputs, extraMinor, "snowball") };
  const base = results.minimum, best = results.avalanche;
  return { extraMinor, results, debts, savedInterestMinor: base.months !== null && best.months !== null ? base.interestMinor - best.interestMinor : 0, monthsSaved: base.months !== null && best.months !== null ? base.months - best.months : null };
}
