import { daysBetween, addDays } from "./dates";
import { normalize, suggestPattern } from "./rules";

/** Pure helpers for reports. Nothing here uses AI: every figure is arithmetic on recorded entries. */
export const merchantKey = (description: string): string => suggestPattern(description) ?? (normalize(description).slice(0, 24) || "(no description)");

export const median = (xs: number[]): number => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

export type Freq = "once" | "weekly" | "fortnightly" | "monthly" | "quarterly" | "yearly";
/** What a payment costs per month on average. A one-off is 0 because it does not repeat. */
export function monthlyEquivalent(amountMinor: number, f: Freq): number {
  switch (f) { case "weekly": return Math.round((amountMinor * 52) / 12); case "fortnightly": return Math.round((amountMinor * 26) / 12); case "monthly": return amountMinor; case "quarterly": return Math.round(amountMinor / 3); case "yearly": return Math.round(amountMinor / 12); default: return 0; }
}

/** 0 = Sunday … 6 = Saturday, for a YYYY-MM-DD date. */
export const weekdayOf = (iso: string): number => new Date(`${iso}T00:00:00Z`).getUTCDay();
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface Recurring { merchant: string; cadence: "weekly" | "monthly"; count: number; typicalMinor: number; monthlyMinor: number; lastDate: string; nextExpected: string; direction: "in" | "out" }

/**
 * Payments that look like they repeat: the same merchant, a steady gap (weekly or monthly), and similar amounts.
 * It is a pattern in your own history, not a confirmed subscription, so it is shown as "looks like".
 */
export function detectRecurring(items: { date: string; amountMinor: number; description: string }[]): Recurring[] {
  const groups = new Map<string, { date: string; amountMinor: number }[]>();
  for (const it of items) {
    if (!it.amountMinor) continue;
    const k = `${it.amountMinor < 0 ? "out" : "in"}|${merchantKey(it.description)}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(it);
  }
  const out: Recurring[] = [];
  for (const [k, list] of groups) {
    if (list.length < 3) continue;
    const sorted = [...list].sort((a, b) => (a.date < b.date ? -1 : 1));
    const gaps = sorted.slice(1).map((x, i) => daysBetween(sorted[i].date, x.date)).filter((g) => g > 0);
    if (gaps.length < 2) continue;
    const g = median(gaps), amts = sorted.map((x) => Math.abs(x.amountMinor)), mid = median(amts);
    const steady = gaps.filter((x) => Math.abs(x - g) <= Math.max(3, g * 0.15)).length / gaps.length >= 0.75;
    const similar = amts.filter((a) => Math.abs(a - mid) <= mid * 0.25).length / amts.length >= 0.75;
    const cadence = g >= 26 && g <= 35 ? "monthly" : g >= 6 && g <= 8 ? "weekly" : null;
    if (!cadence || !steady || !similar) continue;
    const last = sorted[sorted.length - 1].date;
    out.push({ merchant: k.split("|")[1], cadence, count: sorted.length, typicalMinor: mid, monthlyMinor: cadence === "monthly" ? mid : Math.round((mid * 52) / 12), lastDate: last, nextExpected: addDays(last, cadence === "monthly" ? 30 : 7), direction: k.startsWith("out") ? "out" : "in" });
  }
  return out.sort((a, b) => b.monthlyMinor - a.monthlyMinor);
}
