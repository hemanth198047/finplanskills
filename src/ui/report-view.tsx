import { formatMoney } from "@/domain/money";
import type { ReportResult } from "@/server/report-types";

/** Renders any report the same way: headline figures, tables, notes. Numbers come from the report engine only. */
export function ReportView({ r, locale }: { r: ReportResult; locale: string }) {
  const fmt = (kind: string, v: number | string | null) => v === null || v === undefined ? "-" : kind === "money" && typeof v === "number" ? formatMoney(v, r.currency, locale) : kind === "percent" ? `${v}%` : String(v);
  return (
    <div className="space-y-5">
      {r.figures.length > 0 && (
        <section className="card" aria-label="Key figures"><dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {r.figures.map((f) => <div key={f.label}><dt className="text-sm text-ink-soft">{f.label}</dt><dd className="font-display text-2xl font-bold">{fmt(f.kind, f.value)}</dd></div>)}
        </dl></section>
      )}
      {r.tables.map((t, i) => (
        <section key={i} className="card" aria-labelledby={`t${i}`}>
          <h2 id={`t${i}`} className="mb-2 text-xl font-bold">{t.title}</h2>
          {t.rows.length === 0 ? <p className="text-ink-soft">Nothing to show here for these choices.</p> : (
            <div className="overflow-x-auto"><table className="data w-full"><caption className="sr-only">{t.title}</caption>
              <thead><tr>{t.columns.map((c, j) => <th key={c.key} scope="col" className={j === 0 || c.kind === "text" || c.kind === "date" ? "text-left" : "text-right"}>{c.label}</th>)}</tr></thead>
              <tbody>{t.rows.map((row, ri) => <tr key={ri}>{t.columns.map((c, j) => { const v = row[c.key] ?? null, cell = fmt(c.kind, v), left = j === 0 || c.kind === "text" || c.kind === "date"; return j === 0 ? <th key={c.key} scope="row" className="text-left font-bold">{cell}</th> : <td key={c.key} className={left ? "text-left" : "text-right"}>{cell}</td>; })}</tr>)}</tbody></table></div>
          )}
          {t.note && <p className="mt-2 text-sm text-ink-soft">{t.note}</p>}
        </section>
      ))}
      <section className="text-sm text-ink-soft"><p>{r.about}</p>{r.notes.map((n, i) => <p key={i} className="mt-1">{n}</p>)}</section>
    </div>
  );
}
