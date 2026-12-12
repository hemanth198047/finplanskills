import { customPeriod, isValidISODate, periodFor, shiftPeriod, todayIn, type Period, type PeriodKind } from "@/domain/dates";

export type SP = Record<string, string | string[] | undefined>;
export const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const KINDS: PeriodKind[] = ["day", "week", "month", "quarter", "half", "year", "custom"];

export function resolvePeriod(sp: SP, timeZone: string, defaultKind: PeriodKind = "month") {
  const today = todayIn(timeZone);
  const pk = first(sp.p);
  let kind: PeriodKind = KINDS.includes(pk as PeriodKind) ? (pk as PeriodKind) : defaultKind;
  const d = first(sp.d);
  const anchor = d && isValidISODate(d) ? d : today;
  let period: Period | null = null;
  if (kind === "custom") {
    const f = first(sp.from), t = first(sp.to);
    period = f && t ? customPeriod(f, t) : null;
    if (!period) { kind = "month"; }
  }
  if (!period) period = periodFor(kind as Exclude<PeriodKind, "custom">, anchor);
  return { today, kind, period, prev: shiftPeriod(period, -1), next: shiftPeriod(period, 1) };
}
