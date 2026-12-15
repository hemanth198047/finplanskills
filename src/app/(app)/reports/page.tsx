import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { buildReport } from "@/server/reports";
import { resolvePeriod, type SP } from "@/server/period";
import { Money, Notice, PageHeader } from "@/ui/bits";
import { PeriodNav } from "@/ui/period-nav";
import { PrintButton } from "@/ui/print-button";
import { formatDay, periodLabel } from "@/ui/format";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const { kind, period, prev, next } = resolvePeriod(sp, ctx.household.time_zone, "year");
  const r = buildReport(ctx, period);
  const { locale, currency } = ctx.household;
  const M = (n: number, c = "") => <Money minor={n} currency={currency} locale={locale} className={c} />;
  const csv = `/reports/export.csv?p=${kind}&d=${period.start}${kind === "custom" ? `&from=${period.start}&to=${period.end}` : ""}`;

  return (
    <>
      <PageHeader title="Reports" subtitle={`${periodLabel(period, locale)}. Built from what you can see.`} action={<span className="flex flex-wrap gap-2 print:hidden"><Link href="/reports/ask" className="btn btn-primary btn-small">Ask Hearth</Link><Link href="/reports/library" className="btn btn-secondary btn-small">All reports</Link><PrintButton /><a href={csv} className="btn btn-secondary btn-small" download>Download CSV</a></span>} />
      <div className="print:hidden"><PeriodNav base="/reports" kind={kind} period={period} prev={prev} next={next} locale={locale} /></div>
      {r.mixedCurrency && <div className="mb-4"><Notice tone="info">Accounts in other currencies are left out, because we never add different currencies together.</Notice></div>}

      <section className="card" aria-labelledby="sum">
        <h2 id="sum" className="sr-only">Summary</h2>
        <dl className="grid gap-4 sm:grid-cols-4">
          <div><dt className="text-sm text-ink-soft">Money in</dt><dd className="font-display text-2xl font-bold text-lagoon-deep">{M(r.totals.inMinor)}</dd></div>
          <div><dt className="text-sm text-ink-soft">Money out</dt><dd className="font-display text-2xl font-bold text-coral-deep">{M(r.totals.outMinor)}</dd></div>
          <div><dt className="text-sm text-ink-soft">{r.totals.netMinor >= 0 ? "Left over" : "Spent more than came in"}</dt><dd className="font-display text-2xl font-bold">{M(Math.abs(r.totals.netMinor))}</dd></div>
          <div><dt className="text-sm text-ink-soft">Share of income left over</dt><dd className="font-display text-2xl font-bold">{r.leftOverPercent === null ? "-" : `${r.leftOverPercent}%`}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-ink-soft">Moving money between your own accounts is not counted as income or spending. Refunds reduce spending.</p>
      </section>

      {r.months.length > 1 && (
        <section className="card mt-5" aria-labelledby="mon"><h2 id="mon" className="mb-2 text-xl font-bold">Month by month</h2>
          <div className="overflow-x-auto"><table className="data w-full"><caption className="sr-only">Money in, money out and what was left, for each month</caption>
            <thead><tr><th scope="col" className="text-left">Month</th><th scope="col" className="text-right">Money in</th><th scope="col" className="text-right">Money out</th><th scope="col" className="text-right">Net</th></tr></thead>
            <tbody>{r.months.map((m) => <tr key={m.month}><th scope="row" className="text-left font-bold">{formatDay(`${m.month}-15`, locale, { month: "short", year: "numeric" })}</th><td className="text-right">{M(m.inMinor)}</td><td className="text-right">{M(m.outMinor)}</td><td className="text-right">{m.netMinor < 0 ? "-" : ""}{M(Math.abs(m.netMinor))}</td></tr>)}</tbody></table></div>
        </section>
      )}

      <section className="card mt-5" aria-labelledby="cat"><h2 id="cat" className="mb-2 text-xl font-bold">Where it went</h2>
        {r.categories.length === 0 ? <p className="text-ink-soft">No itemised spending in this period.</p> : (
          <div className="overflow-x-auto"><table className="data w-full"><caption className="sr-only">Spending by category</caption>
            <thead><tr><th scope="col" className="text-left">Category</th><th scope="col" className="text-right">Amount</th><th scope="col" className="text-right">Share</th></tr></thead>
            <tbody>{r.categories.map((c) => <tr key={c.id}><th scope="row" className="text-left font-bold">{c.emoji} {c.name}</th><td className="text-right">{M(c.minor)}</td><td className="text-right">{c.sharePercent}%</td></tr>)}</tbody></table></div>)}
        {r.notItemisedMinor > 0 && <p className="mt-2 text-sm text-ink-soft">{M(r.notItemisedMinor, "font-bold")} of spending is in {r.totalsOnlyAccounts === 1 ? "an account" : "accounts"} shared with you as totals only, so it is counted above but not itemised.</p>}
      </section>

      {r.largest.length > 0 && (
        <section className="card mt-5" aria-labelledby="big"><h2 id="big" className="mb-2 text-xl font-bold">Largest payments</h2>
          <ul className="divide-y divide-line">{r.largest.map((t) => <li key={t.id} className="flex flex-wrap justify-between gap-2 py-2"><span><Link href={`/transactions/${t.id}`} className="font-bold">{t.description || "No description"}</Link><span className="block text-sm text-ink-soft">{formatDay(t.date, locale, { day: "numeric", month: "short" })}, {t.account_name}{t.category_name ? `, ${t.category_name}` : ""}</span></span>{M(-t.amount_minor, "font-bold")}</li>)}</ul></section>
      )}
    </>
  );
}
