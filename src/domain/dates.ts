/** Dates are plain ISO strings (YYYY-MM-DD) in the household's local calendar, so time zones cannot shift a transaction's day. */

export type PeriodKind = "day" | "week" | "month" | "quarter" | "half" | "year" | "custom";
export interface Period { kind: PeriodKind; start: string; end: string; label: string } // inclusive

const pad = (n: number) => String(n).padStart(2, "0");
export const toISO = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export function parseISO(s: string): { y: number; m: number; d: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
}
export function isValidISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const { y, m, d } = parseISO(s);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
export function addDays(s: string, n: number): string {
  const { y, m, d } = parseISO(s);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}
export function daysBetween(a: string, b: string): number {
  const A = parseISO(a), B = parseISO(b);
  return Math.round((Date.UTC(B.y, B.m - 1, B.d) - Date.UTC(A.y, A.m - 1, A.d)) / 86400000);
}
export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export function weekday(s: string): number { // 0 = Sunday
  const { y, m, d } = parseISO(s);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Today's date in the household's time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${g("year")}-${g("month")}-${g("day")}`;
}

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export function periodFor(kind: Exclude<PeriodKind, "custom">, anchor: string, weekStartsOn = 1): Period {
  const { y, m } = parseISO(anchor);
  switch (kind) {
    case "day": return { kind, start: anchor, end: anchor, label: anchor };
    case "week": {
      const back = (weekday(anchor) - weekStartsOn + 7) % 7;
      const start = addDays(anchor, -back);
      return { kind, start, end: addDays(start, 6), label: `Week of ${start}` };
    }
    case "month": return { kind, start: toISO(y, m, 1), end: toISO(y, m, daysInMonth(y, m)), label: `${MONTHS[m - 1]} ${y}` };
    case "quarter": {
      const q = Math.floor((m - 1) / 3);
      const sm = q * 3 + 1;
      return { kind, start: toISO(y, sm, 1), end: toISO(y, sm + 2, daysInMonth(y, sm + 2)), label: `Q${q + 1} ${y}` };
    }
    case "half": {
      const h = m <= 6 ? 0 : 1;
      const sm = h * 6 + 1;
      return { kind, start: toISO(y, sm, 1), end: toISO(y, sm + 5, daysInMonth(y, sm + 5)), label: `H${h + 1} ${y}` };
    }
    case "year": return { kind, start: toISO(y, 1, 1), end: toISO(y, 12, 31), label: String(y) };
  }
}
export function customPeriod(start: string, end: string): Period | null {
  if (!isValidISODate(start) || !isValidISODate(end) || start > end) return null;
  return { kind: "custom", start, end, label: `${start} to ${end}` };
}
export function shiftPeriod(p: Period, dir: -1 | 1, weekStartsOn = 1): Period {
  if (p.kind === "custom") {
    const len = daysBetween(p.start, p.end) + 1;
    return { ...p, start: addDays(p.start, dir * len), end: addDays(p.end, dir * len), label: "Custom" };
  }
  if (p.kind === "day") return periodFor("day", addDays(p.start, dir));
  if (p.kind === "week") return periodFor("week", addDays(p.start, dir * 7), weekStartsOn);
  const months = { month: 1, quarter: 3, half: 6, year: 12 }[p.kind];
  const { y, m } = parseISO(p.start);
  const t = (y * 12 + (m - 1)) + dir * months;
  return periodFor(p.kind, toISO(Math.floor(t / 12), (t % 12) + 1, 1), weekStartsOn);
}
export function inPeriod(date: string, p: Pick<Period, "start" | "end">): boolean {
  return date >= p.start && date <= p.end;
}
