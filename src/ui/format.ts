import { parseISO, type Period } from "@/domain/dates";

const asUTC = (iso: string) => { const { y, m, d } = parseISO(iso); return new Date(Date.UTC(y, m - 1, d)); };
export function formatDay(iso: string, locale: string, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat(locale, { ...o, timeZone: "UTC" }).format(asUTC(iso));
}
export function periodLabel(p: Period, locale: string): string {
  switch (p.kind) {
    case "month": return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(asUTC(p.start));
    case "day": return formatDay(p.start, locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    case "week": case "custom": return `${formatDay(p.start, locale, { day: "numeric", month: "short" })} to ${formatDay(p.end, locale)}`;
    default: return p.label;
  }
}
export function relativeDays(n: number | null): string {
  if (n === null) return "never";
  if (n <= 0) return "today";
  if (n === 1) return "yesterday";
  return `${n} days ago`;
}
