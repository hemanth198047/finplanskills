import { addDays, daysBetween, daysInMonth, parseISO, toISO } from "./dates.ts";

export type Frequency = "once" | "weekly" | "fortnightly" | "monthly" | "quarterly" | "yearly";
export const FREQUENCY_LABEL: Record<Frequency, string> = {
  once: "Just once", weekly: "Every week", fortnightly: "Every 2 weeks", monthly: "Every month", quarterly: "Every 3 months", yearly: "Every year",
};

export interface Schedule { frequency: Frequency; /** first due date; also fixes the day of the month */ startDate: string; endDate?: string | null }

const MONTH_STEP: Partial<Record<Frequency, number>> = { monthly: 1, quarterly: 3, yearly: 12 };

/** The n-th due date (0-based). A bill due on the 31st falls on the last day of shorter months, and returns to the 31st after. */
function nth(s: Schedule, n: number): string {
  if (s.frequency === "once") return s.startDate;
  if (s.frequency === "weekly") return addDays(s.startDate, 7 * n);
  if (s.frequency === "fortnightly") return addDays(s.startDate, 14 * n);
  const { y, m, d } = parseISO(s.startDate);
  const total = (m - 1) + n * MONTH_STEP[s.frequency]!;
  const yy = y + Math.floor(total / 12), mm = (total % 12) + 1;
  return toISO(yy, mm, Math.min(d, daysInMonth(yy, mm)));
}

/** Every due date from `from` to `to` inclusive, in order. Never more than 1000 results. */
export function dueDates(s: Schedule, from: string, to: string): string[] {
  const out: string[] = [];
  if (to < from) return out;
  const last = s.endDate && s.endDate < to ? s.endDate : to;
  // Jump close to `from` instead of walking from the start.
  let n = 0;
  if (s.frequency !== "once" && from > s.startDate) {
    const days = daysBetween(s.startDate, from);
    n = Math.max(0, Math.floor(days / (s.frequency === "weekly" ? 7 : s.frequency === "fortnightly" ? 14 : 31 * MONTH_STEP[s.frequency]!)) - 1);
  }
  for (; out.length < 1000; n++) {
    const dt = nth(s, n);
    if (dt > last) break;
    if (dt >= from) out.push(dt);
    if (s.frequency === "once") break;
  }
  return out;
}

export type BillStatus = "overdue" | "due_today" | "due_soon" | "upcoming" | "paid" | "skipped";

/** `remindDays` is how many days before the due date it counts as "due soon". */
export function billStatus(due: string, today: string, remindDays: number, settled?: "paid" | "skipped" | null): BillStatus {
  if (settled) return settled;
  const d = daysBetween(today, due);
  if (d < 0) return "overdue";
  if (d === 0) return "due_today";
  return d <= remindDays ? "due_soon" : "upcoming";
}

export const STATUS_LABEL: Record<BillStatus, string> = {
  overdue: "Overdue", due_today: "Due today", due_soon: "Due soon", upcoming: "Upcoming", paid: "Paid", skipped: "Skipped",
};

// ---- Matching a payment to a bill ----------------------------------------------------------

export interface MatchBill { name: string; dueDate: string; amountMinor: number; estimate: boolean; accountId: string | null; /** money going out (default) or coming in */ direction?: "out" | "in" }
export interface MatchTxn { id: string; accountId: string; date: string; /** signed: money out is negative */ amountMinor: number; description: string }
export interface Match { txnId: string; score: number; reasons: string[] }

const STOP = new Set(["the", "and", "for", "ltd", "pvt", "bill", "payment", "pay", "upi", "neft", "imps", "ach", "to", "from", "of"]);
const words = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));

/**
 * Suggests which transactions might be the payment for a bill. It only suggests: a person confirms.
 * A transaction qualifies when money moved the right way (out for a bill, in for expected income), it is within a week before to ten days after the due date,
 * the amount is close (1% for fixed bills, 25% for estimates), and it is in the bill's account if one is set.
 */
export function matchCandidates(bill: MatchBill, txns: MatchTxn[], max = 3): Match[] {
  const out: Match[] = [];
  const target = Math.abs(bill.amountMinor);
  const tol = bill.estimate ? 0.25 : 0.01;
  const nameWords = new Set(words(bill.name));
  for (const t of txns) {
    if (bill.direction === "in" ? t.amountMinor <= 0 : t.amountMinor >= 0) continue;
    if (bill.accountId && t.accountId !== bill.accountId) continue;
    const off = daysBetween(bill.dueDate, t.date); // negative = paid early
    if (off < -7 || off > 10) continue;
    const amt = Math.abs(t.amountMinor);
    const diff = target === 0 ? 0 : Math.abs(amt - target) / target;
    if (diff > tol) continue;
    const reasons: string[] = [];
    let score = 50;
    if (amt === target) { score += 30; reasons.push("Same amount"); } else { score += Math.round(20 * (1 - diff / tol)); reasons.push(`Amount is ${Math.round(diff * 100)}% different`); }
    score += Math.max(0, 15 - Math.abs(off));
    reasons.push(off === 0 ? "On the due date" : off < 0 ? `${-off} day${off === -1 ? "" : "s"} before the due date` : `${off} day${off === 1 ? "" : "s"} after the due date`);
    const shared = words(t.description).filter((w) => nameWords.has(w));
    if (shared.length) { score += 15; reasons.push(`Description mentions “${shared[0]}”`); }
    out.push({ txnId: t.id, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}
