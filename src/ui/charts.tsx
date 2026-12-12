import { Money } from "./bits";
import { formatDay } from "./format";
import { formatMoney } from "@/domain/money";

/** Money in vs money out: two directly-labelled bars. Colour is backed by the label and icon text, never alone. */
export function InOutBars({ inMinor, outMinor, currency, locale }: { inMinor: number; outMinor: number; currency: string; locale: string }) {
  const max = Math.max(inMinor, outMinor, 1);
  const Row = ({ label, minor, cls, bar }: { label: string; minor: number; cls: string; bar: string }) => (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="font-extrabold">{label}</span>
        <Money minor={minor} currency={currency} locale={locale} className={`font-display text-xl font-bold ${cls}`} />
      </div>
      <div className="h-3.5 rounded-full bg-paper" aria-hidden="true"><div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max((minor / max) * 100, minor > 0 ? 2 : 0)}%` }} /></div>
    </div>
  );
  return <div className="space-y-4"><Row label="Came in" minor={inMinor} cls="money-in" bar="bg-lagoon" /><Row label="Went out" minor={outMinor} cls="money-out" bar="bg-coral" /></div>;
}

export function CategoryBars({ items, total, currency, locale }: { items: { id: string; name: string; emoji: string; minor: number }[]; total: number; currency: string; locale: string }) {
  const shown = items.slice(0, 6);
  const rest = items.slice(6).reduce((s, i) => s + i.minor, 0);
  const rows = rest > 0 ? [...shown, { id: "rest", name: "Everything else", emoji: "➕", minor: rest }] : shown;
  const max = Math.max(...rows.map((r) => r.minor), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate font-bold"><span aria-hidden="true">{r.emoji}</span> {r.name}</span>
            <span className="shrink-0 tnum"><Money minor={r.minor} currency={currency} locale={locale} /> <span className="text-sm text-ink-soft">({Math.round((r.minor / Math.max(total, 1)) * 100)}%)</span></span>
          </div>
          <div className="h-2.5 rounded-full bg-paper" aria-hidden="true"><div className="h-full rounded-full bg-violet" style={{ width: `${(r.minor / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Daily spending as columns, with a text table underneath for screen readers and anyone who prefers numbers. */
export function DailyColumns({ days, currency, locale }: { days: { date: string; minor: number }[]; currency: string; locale: string }) {
  if (days.length === 0) return null;
  const max = Math.max(...days.map((d) => d.minor), 1);
  const peak = days.reduce((a, b) => (b.minor > a.minor ? b : a));
  const dense = days.length > 20;
  return (
    <div>
      <p className="sr-only">{`Daily spending. The busiest day was ${formatDay(peak.date, locale)}. A table with every day follows.`}</p>
      <div className="flex h-40 items-end gap-[3px] border-b-2 border-line sm:gap-1" aria-hidden="true">
        {days.map((d) => (
          <div key={d.date} className="group relative flex h-full min-w-0 flex-1 items-end justify-center" title={`${formatDay(d.date, locale)}: ${formatMoney(d.minor, currency, locale)}`}>
            <div className={`w-full max-w-9 rounded-t-lg ${d === peak ? "bg-coral" : "bg-violet"}`} style={{ height: `${Math.max((d.minor / max) * 100, 2)}%` }} />
          </div>
        ))}
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        {dense ? "Busiest day" : "Highest day"}: <strong>{formatDay(peak.date, locale)}</strong> ({formatMoney(peak.minor, currency, locale)}). Moves between your own accounts are not included.
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer font-extrabold text-violet">View as a table</summary>
        <table className="data mt-2">
          <thead><tr><th scope="col">Day</th><th scope="col">Spent</th></tr></thead>
          <tbody>{days.map((d) => <tr key={d.date}><td>{formatDay(d.date, locale)}</td><td><Money minor={d.minor} currency={currency} locale={locale} /></td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
