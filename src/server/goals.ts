import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { getAccount, listAccounts, NotFoundError, ForbiddenError } from "./accounts.ts";
import { purgeComments } from "./comment-purge.ts";
import { canManageHousehold, type Ctx } from "./context.ts";
import { addDays, isValidISODate, todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { shiftMonth, monthStart, monthEnd, monthOf } from "@/domain/budget";
import { summarizeFlow } from "@/domain/cashflow";
import { emergencyCoverage, goalProgress, nextCycleDate, type Coverage, type GoalProgress, type Repeat } from "@/domain/goals";

export class GoalError extends Error {}
export type GoalKind = "goal" | "sinking_fund" | "emergency";
const KINDS: GoalKind[] = ["goal", "sinking_fund", "emergency"];
const REPEATS: Repeat[] = ["none", "quarterly", "half_yearly", "yearly"];
/** Categories that count as essential spending for the emergency fund. */
export const ESSENTIAL_TIERS = ["essential", "important"] as const;

interface GoalRow {
  id: string; household_id: string; created_by: string; name: string; kind: GoalKind; currency: string; target_minor: number | null; target_date: string | null;
  start_date: string; repeat: Repeat; target_months: number | null; essentials_override_minor: number | null; account_id: string | null;
  visibility: "household" | "private"; archived: number; notes: string | null; created_at: string; creator_name: string; saved_minor: number;
}
export interface GoalView extends GoalRow { canEdit: boolean; account_name: string | null }

export interface GoalInput {
  name: string; kind: GoalKind; targetMinor: number | null; targetDate: string | null; repeat: Repeat; targetMonths: number | null;
  essentialsOverrideMinor: number | null; accountId: string | null; visibility: "household" | "private"; notes: string | null;
  /** money already set aside when the goal is created */
  startingMinor?: number;
}

const canEditRow = (ctx: Ctx, g: Pick<GoalRow, "created_by" | "visibility">) => g.created_by === ctx.memberId || (g.visibility === "household" && canManageHousehold(ctx.role));

function rows(ctx: Ctx, archived = false): GoalRow[] {
  return db().prepare(
    `SELECT g.*, m.display_name creator_name, COALESCE((SELECT SUM(amount_minor) FROM goal_contributions c WHERE c.goal_id=g.id),0) saved_minor
     FROM goals g JOIN members m ON m.id=g.created_by
     WHERE g.household_id=? AND g.archived=? AND (g.visibility='household' OR g.created_by=?) ORDER BY g.created_at`,
  ).all(ctx.household.id, archived ? 1 : 0, ctx.memberId) as unknown as GoalRow[];
}
function accountNames(ctx: Ctx) {
  return new Map(listAccounts(ctx, { includeArchived: true }).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => [a.id, a.name]));
}
const view = (ctx: Ctx, r: GoalRow, names: Map<string, string>): GoalView => ({ ...r, canEdit: canEditRow(ctx, r), account_name: r.account_id ? names.get(r.account_id) ?? null : null });

export function getGoal(ctx: Ctx, id: string): GoalView {
  const r = [...rows(ctx), ...rows(ctx, true)].find((g) => g.id === id);
  if (!r) throw new NotFoundError("That goal");
  return view(ctx, r, accountNames(ctx));
}

function validate(ctx: Ctx, i: GoalInput, today: string) {
  if (!canManageHousehold(ctx.role)) throw new ForbiddenError("Only adults in the household can add goals.");
  const name = i.name.trim();
  if (!name || name.length > 80) throw new GoalError("Give the goal a name, up to 80 characters.");
  if (!KINDS.includes(i.kind)) throw new GoalError("Choose what kind of goal this is.");
  if (i.visibility !== "household" && i.visibility !== "private") throw new GoalError("Choose who can see this goal.");
  if (i.targetDate && !isValidISODate(i.targetDate)) throw new GoalError("Choose a valid target date.");
  if (!REPEATS.includes(i.repeat)) throw new GoalError("Choose how often it repeats.");
  if (i.kind === "emergency") {
    if (!Number.isInteger(i.targetMonths) || i.targetMonths! < 1 || i.targetMonths! > 24) throw new GoalError("Choose a target between 1 and 24 months of essential spending.");
    if (i.essentialsOverrideMinor !== null && !(i.essentialsOverrideMinor > 0)) throw new GoalError("Monthly essential spending must be greater than zero, or left empty.");
  } else {
    if (!Number.isInteger(i.targetMinor) || i.targetMinor! <= 0) throw new GoalError("Enter a target amount greater than zero.");
    if (i.kind === "sinking_fund" && !i.targetDate) throw new GoalError("A sinking fund needs the date the money will be needed.");
    if (i.targetDate && i.targetDate <= today && !i.startingMinor) { /* an already-passed date is allowed when editing; creation is checked below */ }
  }
  if (i.repeat !== "none" && i.kind !== "sinking_fund") throw new GoalError("Only a sinking fund can repeat.");
  if (i.startingMinor !== undefined && (!Number.isInteger(i.startingMinor) || i.startingMinor < 0)) throw new GoalError("The amount already set aside cannot be negative.");
  let currency = ctx.household.currency;
  if (i.accountId) currency = getAccount(ctx, i.accountId, "details").currency;
  return { name, currency };
}

export function createGoal(ctx: Ctx, i: GoalInput, today = todayIn(ctx.household.time_zone)): string {
  const { name, currency } = validate(ctx, i, today);
  if (i.targetDate && i.targetDate <= today) throw new GoalError("The target date must be in the future.");
  const d = db();
  if (i.kind === "emergency" && d.prepare("SELECT 1 FROM goals WHERE household_id=? AND created_by=? AND kind='emergency' AND archived=0").get(ctx.household.id, ctx.memberId))
    throw new GoalError("You already have an emergency fund. Open it to change it.");
  const id = newId(), now = nowIso();
  tx(d, () => {
    d.prepare(
      `INSERT INTO goals(id,household_id,created_by,name,kind,currency,target_minor,target_date,start_date,repeat,target_months,essentials_override_minor,account_id,visibility,notes,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(id, ctx.household.id, ctx.memberId, name, i.kind, currency, i.kind === "emergency" ? null : i.targetMinor, i.targetDate, today, i.repeat, i.kind === "emergency" ? i.targetMonths : null,
      i.kind === "emergency" ? i.essentialsOverrideMinor : null, i.accountId, i.visibility, i.notes?.trim() || null, now, now);
    if (i.startingMinor && i.startingMinor > 0) d.prepare("INSERT INTO goal_contributions(id,goal_id,member_id,date,amount_minor,note,created_at) VALUES (?,?,?,?,?,?,?)").run(newId(), id, ctx.memberId, today, i.startingMinor, "Already set aside", now);
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "goal.created", targetType: "goal", targetId: id, detail: `${i.kind}, ${i.visibility}` });
  return id;
}

export function updateGoal(ctx: Ctx, id: string, i: GoalInput, today = todayIn(ctx.household.time_zone)) {
  const g = getGoal(ctx, id);
  if (!g.canEdit) throw new ForbiddenError("You do not have permission to change this goal.");
  if (g.kind !== i.kind) throw new GoalError("The kind of a goal cannot be changed. Create a new one instead.");
  const { name, currency } = validate(ctx, { ...i, startingMinor: undefined }, today);
  if (i.visibility !== g.visibility && g.created_by !== ctx.memberId) throw new GoalError("Only the person who added this goal can change who can see it.");
  db().prepare("UPDATE goals SET name=?,currency=?,target_minor=?,target_date=?,repeat=?,target_months=?,essentials_override_minor=?,account_id=?,visibility=?,notes=?,updated_at=? WHERE id=?")
    .run(name, currency, g.kind === "emergency" ? null : i.targetMinor, i.targetDate, i.repeat, g.kind === "emergency" ? i.targetMonths : null, g.kind === "emergency" ? i.essentialsOverrideMinor : null, i.accountId, i.visibility, i.notes?.trim() || null, nowIso(), id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "goal.updated", targetType: "goal", targetId: id });
}

export function setArchived(ctx: Ctx, id: string, archived: boolean) {
  const g = getGoal(ctx, id);
  if (!g.canEdit) throw new ForbiddenError("You do not have permission to change this goal.");
  if (!archived && g.kind === "emergency" && db().prepare("SELECT 1 FROM goals WHERE household_id=? AND created_by=? AND kind='emergency' AND archived=0 AND id<>?").get(ctx.household.id, g.created_by, id)) throw new GoalError("There is already an active emergency fund.");
  db().prepare("UPDATE goals SET archived=?, updated_at=? WHERE id=?").run(archived ? 1 : 0, nowIso(), id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: archived ? "goal.archived" : "goal.restored", targetType: "goal", targetId: id });
}

export function deleteGoal(ctx: Ctx, id: string) {
  const g = getGoal(ctx, id);
  if (!g.canEdit) throw new ForbiddenError("You do not have permission to delete this goal.");
  db().prepare("DELETE FROM goals WHERE id=?").run(id);
  purgeComments("goal", id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "goal.deleted", targetType: "goal", targetId: id });
}

// ---- Money set aside ---------------------------------------------------------------------

export function addContribution(ctx: Ctx, goalId: string, c: { date: string; amountMinor: number; direction: "in" | "out"; note?: string | null }, today = todayIn(ctx.household.time_zone)) {
  const g = getGoal(ctx, goalId);
  if (!g.canEdit) throw new ForbiddenError("You do not have permission to change this goal.");
  if (g.archived) throw new GoalError("Restore this goal before adding to it.");
  if (!isValidISODate(c.date) || c.date > today) throw new GoalError("Choose a date that is not in the future.");
  if (!Number.isInteger(c.amountMinor) || c.amountMinor <= 0) throw new GoalError("Enter an amount greater than zero.");
  if (c.direction === "out" && c.amountMinor > g.saved_minor) throw new GoalError("You cannot take out more than is set aside.");
  db().prepare("INSERT INTO goal_contributions(id,goal_id,member_id,date,amount_minor,note,created_at) VALUES (?,?,?,?,?,?,?)")
    .run(newId(), goalId, ctx.memberId, c.date, c.direction === "out" ? -c.amountMinor : c.amountMinor, c.note?.trim().slice(0, 200) || null, nowIso());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: c.direction === "out" ? "goal.withdrawn" : "goal.contributed", targetType: "goal", targetId: goalId });
}

/** Makes the amount set aside equal to `totalMinor` by recording the difference. */
export function setSavedTotal(ctx: Ctx, goalId: string, totalMinor: number, today = todayIn(ctx.household.time_zone)) {
  const g = getGoal(ctx, goalId);
  if (!Number.isInteger(totalMinor) || totalMinor < 0) throw new GoalError("Enter an amount of zero or more.");
  const diff = totalMinor - g.saved_minor;
  if (diff === 0) return;
  addContribution(ctx, goalId, { date: today, amountMinor: Math.abs(diff), direction: diff > 0 ? "in" : "out", note: "Total updated by hand" }, today);
}

export function listContributions(ctx: Ctx, goalId: string) {
  getGoal(ctx, goalId);
  return db().prepare("SELECT c.id, c.date, c.amount_minor, c.note, m.display_name member_name FROM goal_contributions c LEFT JOIN members m ON m.id=c.member_id WHERE c.goal_id=? ORDER BY c.date DESC, c.created_at DESC LIMIT 100")
    .all(goalId) as { id: string; date: string; amount_minor: number; note: string | null; member_name: string | null }[];
}

export function removeContribution(ctx: Ctx, goalId: string, contributionId: string) {
  const g = getGoal(ctx, goalId);
  if (!g.canEdit) throw new ForbiddenError("You do not have permission to change this goal.");
  const c = db().prepare("SELECT amount_minor FROM goal_contributions WHERE id=? AND goal_id=?").get(contributionId, goalId) as { amount_minor: number } | undefined;
  if (!c) throw new NotFoundError("That entry");
  if (g.saved_minor - c.amount_minor < 0) throw new GoalError("Removing this would leave a negative amount set aside. Remove the later withdrawal first.");
  db().prepare("DELETE FROM goal_contributions WHERE id=?").run(contributionId);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "goal.entry_removed", targetType: "goal", targetId: goalId });
}

/** For a repeating sinking fund: takes out what was spent and sets the next due date. */
export function startNextRound(ctx: Ctx, goalId: string, spentMinor: number, today = todayIn(ctx.household.time_zone)) {
  const g = getGoal(ctx, goalId);
  if (!g.canEdit) throw new ForbiddenError("You do not have permission to change this goal.");
  if (g.kind !== "sinking_fund" || g.repeat === "none" || !g.target_date) throw new GoalError("Only a repeating sinking fund has a next round.");
  if (!Number.isInteger(spentMinor) || spentMinor < 0) throw new GoalError("Enter what was spent, or zero.");
  const out = Math.min(spentMinor, g.saved_minor);
  let next = nextCycleDate(g.target_date, g.repeat)!;
  while (next <= today) next = nextCycleDate(next, g.repeat)!; // catch up if several rounds were missed
  tx(db(), () => {
    if (out > 0) db().prepare("INSERT INTO goal_contributions(id,goal_id,member_id,date,amount_minor,note,created_at) VALUES (?,?,?,?,?,?,?)").run(newId(), goalId, ctx.memberId, today, -out, "Spent", nowIso());
    db().prepare("UPDATE goals SET target_date=?, start_date=?, updated_at=? WHERE id=?").run(next, today, nowIso(), goalId);
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "goal.next_round", targetType: "goal", targetId: goalId });
  return { nextDate: next, takenOutMinor: out };
}

// ---- Views with the numbers worked out ---------------------------------------------------

/** Average monthly spending on essential and important categories over up to three full months, from spending the viewer can see. Null when there is too little history. */
export function monthlyEssentials(ctx: Ctx, today = todayIn(ctx.household.time_zone)): { minor: number; months: number } | null {
  const cur = monthOf(today);
  const from = monthStart(shiftMonth(cur, -3)), to = monthEnd(shiftMonth(cur, -1));
  const ids = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted && a.currency === ctx.household.currency).map((a) => a.id);
  if (!ids.length) return null;
  const ph = ids.map(() => "?").join(",");
  const active = (db().prepare(`SELECT DISTINCT substr(date,1,7) m FROM transactions WHERE account_id IN (${ph}) AND date BETWEEN ? AND ?`).all(...ids, from, to) as { m: string }[]).length;
  if (active < 2) return null;
  const txs = db().prepare(
    `SELECT t.amount_minor, t.kind, t.date, t.currency, t.category_id FROM transactions t JOIN categories c ON c.id=t.category_id
     WHERE t.account_id IN (${ph}) AND t.date BETWEEN ? AND ? AND c.tier IN (${ESSENTIAL_TIERS.map(() => "?").join(",")})`,
  ).all(...ids, from, to, ...ESSENTIAL_TIERS) as unknown as Parameters<typeof summarizeFlow>[0];
  const total = summarizeFlow(txs).out_minor;
  return total > 0 ? { minor: Math.round(total / active), months: active } : null;
}

export interface GoalWithProgress extends GoalView {
  progress: GoalProgress | null; coverage: Coverage | null;
  essentials: { minor: number | null; source: "you" | "history" | null; months: number | null } | null;
}

export function listGoals(ctx: Ctx, opts: { archived?: boolean } = {}, today: string = todayIn(ctx.household.time_zone)): GoalWithProgress[] {
  const names = accountNames(ctx);
  const d = db();
  const ess = monthlyEssentials(ctx, today);
  return rows(ctx, !!opts.archived).map((r) => {
    const g = view(ctx, r, names);
    if (g.kind === "emergency") {
      const minor = g.essentials_override_minor ?? ess?.minor ?? null;
      return { ...g, progress: null, essentials: { minor, source: g.essentials_override_minor ? "you" : ess ? "history" : null, months: g.essentials_override_minor ? null : ess?.months ?? null },
        coverage: emergencyCoverage(g.saved_minor, minor, g.target_months ?? 6) };
    }
    const last90 = (d.prepare("SELECT COALESCE(SUM(amount_minor),0) s FROM goal_contributions WHERE goal_id=? AND date BETWEEN ? AND ?").get(g.id, addDays(today, -89), today) as { s: number }).s;
    return { ...g, coverage: null, essentials: null, progress: goalProgress({ targetMinor: g.target_minor!, savedMinor: g.saved_minor, startDate: g.start_date, targetDate: g.target_date, today, last90NetMinor: last90 }) };
  });
}

export function goalWithProgress(ctx: Ctx, id: string, today = todayIn(ctx.household.time_zone)): GoalWithProgress {
  const g = getGoal(ctx, id);
  const found = listGoals(ctx, { archived: !!g.archived }, today).find((x) => x.id === id);
  if (!found) throw new NotFoundError("That goal");
  return found;
}

/** Accounts where the goals pointing at them add up to more than the account holds. Counts only goals and accounts the viewer can see. */
export function earmarkWarnings(ctx: Ctx, today = todayIn(ctx.household.time_zone)) {
  const goals = listGoals(ctx, {}, today).filter((g) => g.account_id);
  const by = new Map<string, number>();
  for (const g of goals) by.set(g.account_id!, (by.get(g.account_id!) ?? 0) + g.saved_minor);
  return listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted && by.has(a.id) && by.get(a.id)! > Math.max(0, a.balance_minor))
    .map((a) => ({ accountId: a.id, name: a.name, balanceMinor: a.balance_minor, earmarkedMinor: by.get(a.id)!, currency: a.currency }));
}
