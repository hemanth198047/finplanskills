import { db, newId, nowIso, tx } from "./db.ts";
import { purgeComments } from "./comment-purge.ts";
import { audit } from "./audit.ts";
import { getAccount, listAccounts, NotFoundError, ForbiddenError } from "./accounts.ts";
import { createTransaction } from "./transactions.ts";
import { canManageHousehold, type Ctx } from "./context.ts";
import { addDays, isValidISODate, todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { currencyExponent, minorToMajor } from "@/domain/money";
import { billStatus, dueDates, matchCandidates, type BillStatus, type Frequency, type Match, type Schedule } from "@/domain/recurrence";

export class BillError extends Error {}
export const BILL_KINDS = ["bill", "emi", "subscription", "rent", "other"] as const;
import { BILL_KIND_LABEL, type BillKind } from "./bill-labels.ts";
export { BILL_KIND_LABEL, type BillKind };
const FREQS: Frequency[] = ["once", "weekly", "fortnightly", "monthly", "quarterly", "yearly"];
/** Unsettled due dates older than this are no longer listed, so an old forgotten bill does not nag forever. */
export const LOOKBACK_DAYS = 45;

interface BillRow {
  id: string; household_id: string; created_by: string; name: string; kind: BillKind; amount_minor: number; amount_is_estimate: number; currency: string;
  category_id: string | null; account_id: string | null; frequency: Frequency; start_date: string; end_date: string | null; remind_days: number;
  visibility: "private" | "household"; direction: "out" | "in"; active: number; notes: string | null; created_at: string; creator_name: string;
}
export interface BillView extends BillRow { canEdit: boolean; account_name: string | null }

export interface BillInput {
  name: string; kind: BillKind; amountMinor: number; estimate: boolean; accountId: string | null; categoryId: string | null;
  frequency: Frequency; startDate: string; endDate: string | null; remindDays: number; visibility: "private" | "household"; notes: string | null;
  /** "in" = money expected to arrive, such as salary */ direction: "out" | "in";
}

const canEditRow = (ctx: Ctx, b: Pick<BillRow, "created_by" | "visibility">) =>
  b.created_by === ctx.memberId || (b.visibility === "household" && canManageHousehold(ctx.role));

function visibleRows(ctx: Ctx, onlyActive = false): BillRow[] {
  return db().prepare(
    `SELECT b.*, m.display_name creator_name FROM bills b JOIN members m ON m.id=b.created_by
     WHERE b.household_id=? AND (b.visibility='household' OR b.created_by=?) ${onlyActive ? "AND b.active=1" : ""} ORDER BY b.name`,
  ).all(ctx.household.id, ctx.memberId) as unknown as BillRow[];
}

/** Names an account only if the viewer is allowed to see it; otherwise the bill just shows no account. */
function accountNames(ctx: Ctx) {
  return new Map(listAccounts(ctx, { includeArchived: true }).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => [a.id, a.name]));
}
const toView = (ctx: Ctx, r: BillRow, names: Map<string, string>): BillView => ({ ...r, canEdit: canEditRow(ctx, r), account_name: r.account_id ? names.get(r.account_id) ?? null : null });

export function getBill(ctx: Ctx, id: string): BillView {
  const r = visibleRows(ctx).find((b) => b.id === id);
  if (!r) throw new NotFoundError("That bill");
  return toView(ctx, r, accountNames(ctx));
}
export function listBills(ctx: Ctx): BillView[] {
  const names = accountNames(ctx);
  return visibleRows(ctx).map((r) => toView(ctx, r, names));
}

function validate(ctx: Ctx, i: BillInput) {
  if (!canManageHousehold(ctx.role)) throw new ForbiddenError("Only adults in the household can add bills.");
  const name = i.name.trim();
  if (!name || name.length > 80) throw new BillError("Give the bill a name, up to 80 characters.");
  if (!BILL_KINDS.includes(i.kind)) throw new BillError("Choose what kind of payment this is.");
  if (!Number.isInteger(i.amountMinor) || i.amountMinor <= 0) throw new BillError("Enter an amount greater than zero.");
  if (!FREQS.includes(i.frequency)) throw new BillError("Choose how often it repeats.");
  if (!isValidISODate(i.startDate)) throw new BillError("Choose a valid first due date.");
  if (i.endDate && (!isValidISODate(i.endDate) || i.endDate < i.startDate)) throw new BillError("The last due date cannot be before the first.");
  if (!Number.isInteger(i.remindDays) || i.remindDays < 0 || i.remindDays > 30) throw new BillError("Choose a reminder between 0 and 30 days before.");
  if (i.visibility !== "private" && i.visibility !== "household") throw new BillError("Choose who can see this bill.");
  if (i.direction !== "out" && i.direction !== "in") throw new BillError("Choose whether money goes out or comes in.");
  let currency = ctx.household.currency;
  if (i.accountId) currency = getAccount(ctx, i.accountId, "details").currency;
  if (i.categoryId && !db().prepare("SELECT 1 FROM categories WHERE id=? AND household_id=?").get(i.categoryId, ctx.household.id)) throw new BillError("Choose a category from your list.");
  return { name, currency };
}

export function createBill(ctx: Ctx, i: BillInput): string {
  const { name, currency } = validate(ctx, i);
  const id = newId(), now = nowIso();
  db().prepare(
    `INSERT INTO bills(id,household_id,created_by,name,kind,amount_minor,amount_is_estimate,currency,category_id,account_id,frequency,start_date,end_date,remind_days,visibility,direction,notes,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, ctx.household.id, ctx.memberId, name, i.kind, i.amountMinor, i.estimate ? 1 : 0, currency, i.categoryId, i.accountId, i.frequency, i.startDate, i.endDate, i.remindDays, i.visibility, i.direction, i.notes?.trim() || null, now, now);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "bill.created", targetType: "bill", targetId: id, detail: `${i.kind}, ${i.frequency}, ${i.visibility}` });
  return id;
}

export function updateBill(ctx: Ctx, id: string, i: BillInput) {
  const b = getBill(ctx, id);
  if (!b.canEdit) throw new ForbiddenError("You do not have permission to change this bill.");
  const { name, currency } = validate(ctx, i);
  if (i.visibility !== b.visibility && b.created_by !== ctx.memberId) throw new BillError("Only the person who added this bill can change who can see it.");
  db().prepare(
    `UPDATE bills SET name=?,kind=?,amount_minor=?,amount_is_estimate=?,currency=?,category_id=?,account_id=?,frequency=?,start_date=?,end_date=?,remind_days=?,visibility=?,direction=?,notes=?,updated_at=? WHERE id=?`,
  ).run(name, i.kind, i.amountMinor, i.estimate ? 1 : 0, currency, i.categoryId, i.accountId, i.frequency, i.startDate, i.endDate, i.remindDays, i.visibility, i.direction, i.notes?.trim() || null, nowIso(), id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "bill.updated", targetType: "bill", targetId: id });
}

export function setBillActive(ctx: Ctx, id: string, active: boolean) {
  const b = getBill(ctx, id);
  if (!b.canEdit) throw new ForbiddenError("You do not have permission to change this bill.");
  db().prepare("UPDATE bills SET active=?, updated_at=? WHERE id=?").run(active ? 1 : 0, nowIso(), id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: active ? "bill.resumed" : "bill.paused", targetType: "bill", targetId: id });
}

/** Deleting a bill removes its schedule and history. Transactions that paid it are kept. */
export function deleteBill(ctx: Ctx, id: string) {
  const b = getBill(ctx, id);
  if (!b.canEdit) throw new ForbiddenError("You do not have permission to delete this bill.");
  db().prepare("DELETE FROM bills WHERE id=?").run(id);
  purgeComments("bill", id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "bill.deleted", targetType: "bill", targetId: id });
}

// ---- Occurrences -------------------------------------------------------------------------

interface OccRow { bill_id: string; due_date: string; status: "paid" | "skipped"; amount_minor: number | null; paid_on: string | null; transaction_id: string | null }
export interface Occurrence {
  bill: BillView; dueDate: string; status: BillStatus; amountMinor: number; estimate: boolean;
  settled: { amountMinor: number | null; paidOn: string | null; transactionId: string | null } | null;
  matches: Match[];
}

const schedule = (b: BillRow): Schedule => ({ frequency: b.frequency, startDate: b.start_date, endDate: b.end_date });

/** Transactions this person may look at that could be a bill payment and are not already linked to one. */
function paymentCandidates(ctx: Ctx, from: string, to: string) {
  const ids = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => a.id);
  if (!ids.length) return [];
  const ph = ids.map(() => "?").join(",");
  return db().prepare(
    `SELECT id, account_id accountId, date, amount_minor amountMinor, description FROM transactions
     WHERE account_id IN (${ph}) AND kind IN ('expense','income') AND amount_minor<>0 AND date BETWEEN ? AND ?
       AND id NOT IN (SELECT transaction_id FROM bill_occurrences WHERE transaction_id IS NOT NULL)`,
  ).all(...ids, from, to) as { id: string; accountId: string; date: string; amountMinor: number; description: string }[];
}

/** Due dates between `from` and `to`, with status and suggested matching payments. Unsettled dates older than the lookback are left out. */
export function occurrences(ctx: Ctx, from: string, to: string, today = todayIn(ctx.household.time_zone), opts: { withMatches?: boolean } = {}): Occurrence[] {
  const names = accountNames(ctx);
  const bills = visibleRows(ctx, true);
  const settledRows = bills.length
    ? db().prepare(`SELECT bill_id,due_date,status,amount_minor,paid_on,transaction_id FROM bill_occurrences WHERE bill_id IN (${bills.map(() => "?").join(",")}) AND due_date BETWEEN ? AND ?`).all(...bills.map((b) => b.id), from, to) as unknown as OccRow[]
    : [];
  const done = new Map(settledRows.map((o) => [`${o.bill_id}|${o.due_date}`, o]));
  const oldest = addDays(today, -LOOKBACK_DAYS);
  const out: Occurrence[] = [];
  for (const b of bills) {
    for (const due of dueDates(schedule(b), from, to)) {
      const s = done.get(`${b.id}|${due}`);
      if (!s && due < oldest) continue;
      out.push({
        bill: toView(ctx, b, names), dueDate: due, estimate: !!b.amount_is_estimate,
        status: billStatus(due, today, b.remind_days, s?.status ?? null),
        amountMinor: s?.amount_minor ?? b.amount_minor,
        settled: s ? { amountMinor: s.amount_minor, paidOn: s.paid_on, transactionId: s.transaction_id } : null,
        matches: [],
      });
    }
  }
  if (opts.withMatches) {
    const open = out.filter((o) => !o.settled && o.dueDate <= addDays(today, 7));
    if (open.length) {
      const cands = paymentCandidates(ctx, addDays(open.reduce((m, o) => (o.dueDate < m ? o.dueDate : m), open[0].dueDate), -7), today);
      for (const o of open) o.matches = matchCandidates({ name: o.bill.name, dueDate: o.dueDate, amountMinor: o.bill.amount_minor, estimate: o.estimate, accountId: o.bill.account_id, direction: o.bill.direction }, cands);
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.bill.name.localeCompare(b.bill.name));
}

/** Everything a person can see about one bill's recent history (settled items, newest first). */
export function history(ctx: Ctx, id: string) {
  getBill(ctx, id);
  return db().prepare("SELECT due_date, status, amount_minor, paid_on, transaction_id FROM bill_occurrences WHERE bill_id=? ORDER BY due_date DESC LIMIT 24").all(id) as unknown as OccRow[];
}

export type SettleAction =
  | { type: "link"; transactionId: string }
  | { type: "record"; accountId: string; date: string; amountMinor: number }
  | { type: "mark_paid"; date: string; amountMinor: number }
  | { type: "skip" };

export function settle(ctx: Ctx, billId: string, dueDate: string, a: SettleAction) {
  const b = getBill(ctx, billId);
  if (!b.canEdit) throw new ForbiddenError("You do not have permission to change this bill.");
  if (!isValidISODate(dueDate) || dueDates(schedule(b), dueDate, dueDate).length !== 1) throw new BillError("That is not a due date for this bill.");
  const d = db();
  if (d.prepare("SELECT 1 FROM bill_occurrences WHERE bill_id=? AND due_date=?").get(billId, dueDate)) throw new BillError("This payment is already settled. Undo it first if you need to change it.");
  const now = nowIso();
  const ins = (status: "paid" | "skipped", amount: number | null, paidOn: string | null, txId: string | null) =>
    d.prepare("INSERT INTO bill_occurrences(id,bill_id,due_date,status,amount_minor,paid_on,transaction_id,settled_by,settled_at) VALUES (?,?,?,?,?,?,?,?,?)").run(newId(), billId, dueDate, status, amount, paidOn, txId, ctx.memberId, now);

  if (a.type === "skip") ins("skipped", null, null, null);
  else if (a.type === "mark_paid") {
    if (!isValidISODate(a.date) || !(a.amountMinor > 0)) throw new BillError("Enter the date paid and an amount greater than zero.");
    ins("paid", a.amountMinor, a.date, null);
  } else if (a.type === "link") {
    const t = paymentCandidates(ctx, "0000-01-01", "9999-12-31").find((x) => x.id === a.transactionId);
    if (!t || (b.direction === "in" ? t.amountMinor <= 0 : t.amountMinor >= 0)) throw new BillError("That transaction cannot be linked. It may already be used for another payment.");
    ins("paid", Math.abs(t.amountMinor), t.date, t.id);
  } else {
    if (!isValidISODate(a.date) || !(a.amountMinor > 0)) throw new BillError("Enter the date paid and an amount greater than zero.");
    tx(d, () => {
      const txId = createTransaction(ctx, {
        accountId: a.accountId, kind: b.direction === "in" ? "income" : "expense", amountMinor: a.amountMinor, date: a.date, description: b.name,
        categoryId: b.category_id, scope: b.visibility === "household" ? "shared" : "personal", notes: null,
      });
      ins("paid", a.amountMinor, a.date, txId);
    });
  }
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: a.type === "skip" ? "bill.skipped" : "bill.paid", targetType: "bill", targetId: billId, detail: a.type });
}

/** Re-opens a settled payment. A transaction that was created or linked stays as it is. */
export function undoSettle(ctx: Ctx, billId: string, dueDate: string) {
  const b = getBill(ctx, billId);
  if (!b.canEdit) throw new ForbiddenError("You do not have permission to change this bill.");
  db().prepare("DELETE FROM bill_occurrences WHERE bill_id=? AND due_date=?").run(billId, dueDate);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "bill.reopened", targetType: "bill", targetId: billId });
}

// ---- Summaries ---------------------------------------------------------------------------

export interface DueSummary { days: number; totalMinor: number; count: number; overdueCount: number; hasEstimate: boolean; next: Occurrence[] }
/** Unsettled payments in the household currency that are overdue or due in the next `days` days. Reminders live inside the app. */
export function dueSummary(ctx: Ctx, days = 14, today = todayIn(ctx.household.time_zone)): DueSummary {
  const open = occurrences(ctx, addDays(today, -LOOKBACK_DAYS), addDays(today, days), today).filter((o) => !o.settled && o.bill.currency === ctx.household.currency && o.bill.direction === "out");
  return {
    days, totalMinor: open.reduce((s, o) => s + o.amountMinor, 0), count: open.length, overdueCount: open.filter((o) => o.status === "overdue").length,
    hasEstimate: open.some((o) => o.estimate), next: open.slice(0, 5),
  };
}

// ---- Calendar file -----------------------------------------------------------------------

const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function fold(line: string) {
  const out: string[] = []; let cur = "";
  for (const ch of line) { if (Buffer.byteLength(cur + ch) > 73) { out.push(cur); cur = " " + ch; } else cur += ch; }
  out.push(cur);
  return out.join("\r\n");
}
/** iCalendar file of upcoming unsettled payments the person can see, with a reminder on each. Contains no account names. */
export function buildIcs(ctx: Ctx, today = todayIn(ctx.household.time_zone), now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hearth//Bills//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Hearth bills"];
  for (const o of occurrences(ctx, today, addDays(today, 365), today).filter((x) => !x.settled)) {
    const ymd = o.dueDate.replace(/-/g, "");
    const next = addDays(o.dueDate, 1).replace(/-/g, "");
    const amount = `${o.bill.currency} ${minorToMajor(o.amountMinor, o.bill.currency).toFixed(currencyExponent(o.bill.currency))}${o.estimate ? " (estimate)" : ""}`;
    lines.push("BEGIN:VEVENT", `UID:${o.bill.id}-${ymd}@hearth.local`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${esc(o.bill.direction === "in" ? `${o.bill.name} expected` : `${o.bill.name} due`)}`, `DESCRIPTION:${esc(`${amount}. ${BILL_KIND_LABEL[o.bill.kind]}.`)}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`${o.bill.name} is due soon`)}`, `TRIGGER:-P${o.bill.remind_days}D`, "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
