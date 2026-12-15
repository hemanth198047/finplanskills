import { shiftMonth, monthOf } from "@/domain/budget";
import { formatDay } from "./format";

/** "about 4 years 3 months" */
export function lengthLabel(months: number | null): string {
  if (months === null) return "Not within 50 years";
  if (months === 0) return "Nothing to pay";
  const y = Math.floor(months / 12), m = months % 12;
  return [y ? `${y} year${y === 1 ? "" : "s"}` : "", m ? `${m} month${m === 1 ? "" : "s"}` : ""].filter(Boolean).join(" ");
}
export function monthName(today: string, months: number | null, locale: string): string {
  return months === null || months === 0 ? "-" : formatDay(`${shiftMonth(monthOf(today), months)}-15`, locale, { month: "short", year: "numeric" });
}
