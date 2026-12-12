import Link from "next/link";
import { Icon } from "./icons";
import { periodLabel } from "./format";
import type { Period, PeriodKind } from "@/domain/dates";

const KINDS: { k: PeriodKind; label: string }[] = [
  { k: "week", label: "Week" }, { k: "month", label: "Month" }, { k: "quarter", label: "Quarter" }, { k: "half", label: "6 months" }, { k: "year", label: "Year" },
];

export function PeriodNav({ base, kind, period, prev, next, locale, extra = "" }: { base: string; kind: PeriodKind; period: Period; prev: Period; next: Period; locale: string; extra?: string }) {
  const href = (k: PeriodKind, anchor: string) => `${base}?p=${k}&d=${anchor}${extra}`;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1" role="group" aria-label="Move between periods">
        <Link href={href(kind, prev.start)} className="btn btn-secondary btn-small !px-3" aria-label="Previous period"><Icon name="arrowL" size={18} /></Link>
        <span className="min-w-36 px-2 text-center font-display text-lg font-bold" aria-live="polite">{periodLabel(period, locale)}</span>
        <Link href={href(kind, next.start)} className="btn btn-secondary btn-small !px-3" aria-label="Next period"><Icon name="arrowR" size={18} /></Link>
      </div>
      <nav aria-label="Period length" className="flex flex-wrap gap-1.5">
        {KINDS.map((o) => <Link key={o.k} href={href(o.k, period.start)} className="pill" aria-current={kind === o.k ? "true" : undefined}>{o.label}</Link>)}
      </nav>
    </div>
  );
}
