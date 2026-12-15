import { db, newId, nowIso } from "./db.ts";
import { audit } from "./audit.ts";
import { buildDashboard } from "./dashboard.ts";
import { budgetMonth } from "./budgets.ts";
import { occurrences } from "./bills.ts";
import { listGoals } from "./goals.ts";
import { listDebts } from "./debts.ts";
import { NotFoundError, ForbiddenError } from "./accounts.ts";
import type { Ctx } from "./context.ts";
import { isMonth, monthEnd, monthStart, shiftMonth, monthOf } from "@/domain/budget";
import { periodFor, todayIn } from "@/domain/dates";

export class ReviewError extends Error {}
export const NOTE_KINDS = { went_well: "What went well", change: "What we want to change", decision: "One decision for next month" } as const;
export type NoteKind = keyof typeof NOTE_KINDS;
export const canReflect = (role: string) => role === "owner" || role === "adult" || role === "teen";

export interface CategoryMove { id: string; name: string; emoji: string; minor: number; prevMinor: number }
export interface Review {
  month: string; inProgress: boolean;
  flow: { inMinor: number; outMinor: number; netMinor: number };
  prevFlow: { inMinor: number; outMinor: number };
  categories: CategoryMove[];
  budgets: { budgeted: number; spent: number; over: { name: string; emoji: string; spentMinor: number; budgetMinor: number }[]; near: number } | null;
  bills: { paid: number; skipped: number; overdue: number; open: number; total: number };
  goals: { name: string; id: string; addedMinor: number; savedMinor: number; done: boolean }[];
  debts: { name: string; id: string; startMinor: number; endMinor: number }[];
  uncategorised: number;
  notes: { id: string; kind: NoteKind; body: string; member_name: string; mine: boolean }[];
}

export function lastFullMonth(today: string) { return shiftMonth(monthOf(today), -1); }

/** Everything is computed from what this person can see, so two members can see different reviews. */
export function buildReview(ctx: Ctx, month: string, today = todayIn(ctx.household.time_zone)): Review {
  if (!isMonth(month) || month > monthOf(today)) throw new ReviewError("Choose a month that has started.");
  const period = periodFor("month", monthStart(month)), prev = periodFor("month", monthStart(shiftMonth(month, -1)));
  const d = buildDashboard(ctx, period, prev);
  const dPrev = buildDashboard(ctx, prev, periodFor("month", monthStart(shiftMonth(month, -2))));
  const prevByCat = new Map(dPrev.categories.map((c) => [c.id, c.minor]));
  const categories = d.categories.slice(0, 8).map((c) => ({ ...c, prevMinor: prevByCat.get(c.id) ?? 0 }));

  const bm = budgetMonth(ctx, month, today);
  const budgets = bm.lines.length ? {
    budgeted: bm.totals.budgetedMinor, spent: bm.totals.spentMinor, near: bm.totals.near,
    over: bm.lines.filter((l) => l.state === "over").map((l) => ({ name: l.name, emoji: l.emoji, spentMinor: l.spentMinor, budgetMinor: l.availableMinor })),
  } : null;

  const occ = occurrences(ctx, monthStart(month), monthEnd(month), today).filter((o) => o.bill.direction !== "in");
  const bills = {
    paid: occ.filter((o) => o.status === "paid").length, skipped: occ.filter((o) => o.status === "skipped").length,
    overdue: occ.filter((o) => o.status === "overdue").length, open: occ.filter((o) => !["paid", "skipped", "overdue"].includes(o.status)).length, total: occ.length,
  };

  const from = monthStart(month), to = monthEnd(month);
  const goals = listGoals(ctx, {}, today).map((g) => {
    const added = (db().prepare("SELECT COALESCE(SUM(amount_minor),0) s FROM goal_contributions WHERE goal_id=? AND date BETWEEN ? AND ?").get(g.id, from, to) as { s: number }).s;
    return { name: g.name, id: g.id, addedMinor: added, savedMinor: g.saved_minor, done: g.progress?.done ?? false };
  }).filter((g) => g.addedMinor !== 0 || g.done);

  const bal = (id: string, onOrBefore: string, strictlyBefore = false) => (db().prepare(
    `SELECT balance_minor b FROM debt_balance_log WHERE debt_id=? AND date ${strictlyBefore ? "<" : "<="} ? ORDER BY date DESC, created_at DESC LIMIT 1`).get(id, onOrBefore) as { b: number } | undefined)?.b;
  const debts = listDebts(ctx).flatMap((x) => {
    const end = bal(x.id, to), start = bal(x.id, from, true) ?? bal(x.id, to);
    return end === undefined || start === undefined || start === end ? [] : [{ name: x.name, id: x.id, startMinor: start, endMinor: end }];
  });

  const notes = (db().prepare(
    `SELECT n.id, n.kind, n.body, n.member_id, m.display_name member_name FROM review_notes n JOIN members m ON m.id=n.member_id WHERE n.household_id=? AND n.month=? ORDER BY n.created_at`,
  ).all(ctx.household.id, month) as { id: string; kind: NoteKind; body: string; member_id: string; member_name: string }[])
    .map((n) => ({ id: n.id, kind: n.kind, body: n.body, member_name: n.member_name, mine: n.member_id === ctx.memberId }));

  return {
    month, inProgress: month === monthOf(today),
    flow: { inMinor: d.flow.in_minor, outMinor: d.flow.out_minor, netMinor: d.flow.net_minor },
    prevFlow: { inMinor: d.prevFlow.in_minor, outMinor: d.prevFlow.out_minor },
    categories, budgets, bills, goals, debts, uncategorised: d.review.uncategorised, notes,
  };
}

export function addNote(ctx: Ctx, month: string, kind: NoteKind, body: string, today = todayIn(ctx.household.time_zone)) {
  if (!canReflect(ctx.role)) throw new ForbiddenError("Only adults and teenagers can add review notes.");
  if (!isMonth(month) || month > monthOf(today)) throw new ReviewError("Choose a month that has started.");
  if (!(kind in NOTE_KINDS)) throw new ReviewError("Choose which prompt this answers.");
  const text = body.trim();
  if (!text) throw new ReviewError("Write something first.");
  if (text.length > 500) throw new ReviewError("Keep notes under 500 characters.");
  const id = newId();
  db().prepare("INSERT INTO review_notes(id,household_id,member_id,month,kind,body,created_at) VALUES (?,?,?,?,?,?,?)").run(id, ctx.household.id, ctx.memberId, month, kind, text, nowIso());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "review.note_added", targetType: "review", targetId: month });
  return id;
}
export function deleteNote(ctx: Ctx, id: string) {
  const n = db().prepare("SELECT member_id, month FROM review_notes WHERE id=? AND household_id=?").get(id, ctx.household.id) as { member_id: string; month: string } | undefined;
  if (!n) throw new NotFoundError("That note");
  if (n.member_id !== ctx.memberId) throw new ForbiddenError("You can only delete your own notes.");
  db().prepare("DELETE FROM review_notes WHERE id=?").run(id);
  return n.month;
}
