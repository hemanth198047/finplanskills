import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { comparePlans } from "@/server/debts";
import { STRATEGY_LABEL, type Strategy } from "@/domain/debt";
import { parseMoney, currencyExponent, minorToMajor } from "@/domain/money";
import { todayIn } from "@/domain/dates";
import { first, type SP } from "@/server/period";
import { EmptyState, Money, Notice, PageHeader } from "@/ui/bits";
import { lengthLabel, monthName } from "@/ui/debt-bits";

export const metadata: Metadata = { title: "Payoff plans" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const { locale, currency } = ctx.household, today = todayIn(ctx.household.time_zone);
  const raw = first(sp.extra) ?? "";
  const parsed = raw ? parseMoney(raw, currency) : 0;
  const bad = raw !== "" && (parsed === null || parsed < 0);
  const extra = bad || parsed === null ? 0 : parsed;
  const c = comparePlans(ctx, extra);
  const M = (n: number, cls = "") => <Money minor={n} currency={currency} locale={locale} className={cls} />;
  const name = (id: string) => c.debts.find((d) => d.id === id)?.name ?? "";
  const shown: Strategy[] = extra > 0 ? ["minimum", "avalanche", "snowball"] : ["minimum"];

  return (
    <>
      <PageHeader back={{ href: "/debts", label: "Debts" }} title="Payoff plans" subtitle="What would a little extra each month change? Try a number. Nothing here is saved." />
      {c.debts.length === 0 ? <EmptyState title="Nothing to plan yet" icon="bank" action={<Link href="/debts/new" className="btn btn-primary">Add a loan</Link>}>Add at least one loan or card balance first.</EmptyState> : (
        <>
          <form className="card mb-5 flex flex-wrap items-end gap-3" method="get">
            <div><label htmlFor="extra" className="mb-1 block font-extrabold">Extra you could pay each month ({currency})</label>
              <input id="extra" name="extra" inputMode="decimal" autoComplete="off" className="input" defaultValue={raw || (extra ? String(minorToMajor(extra, currency).toFixed(currencyExponent(currency))) : "")} placeholder="0" aria-describedby="extra-help" />
              <p id="extra-help" className="mt-1 text-sm text-ink-soft">On top of your regular payments.</p></div>
            <button className="btn btn-primary">Compare</button>
          </form>
          {bad && <div className="mb-4"><Notice tone="warn">That extra amount is not a number we can read, so the plans below show regular payments only.</Notice></div>}
          {c.results.minimum.stuck.length > 0 && <div className="mb-4"><Notice tone="warn">{c.results.minimum.stuck.map(name).join(", ")}: the regular payment is smaller than the monthly interest, so the balance does not fall without extra money.</Notice></div>}
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-3 [&>*]:min-w-0">
            {shown.map((s) => { const r = c.results[s]; return (
              <li key={s} className="card">
                <h2 className="text-xl font-extrabold">{STRATEGY_LABEL[s].title}</h2>
                <p className="mb-3 text-sm text-ink-soft">{STRATEGY_LABEL[s].blurb}</p>
                <dl className="space-y-2">
                  <div><dt className="text-sm text-ink-soft">Debt-free in</dt><dd className="font-display text-2xl font-bold">{lengthLabel(r.months)}</dd>{r.months ? <dd className="text-sm text-ink-soft">around {monthName(today, r.months, locale)}</dd> : null}</div>
                  <div><dt className="text-sm text-ink-soft">Interest paid (estimate)</dt><dd className="font-bold">{r.months === null ? "Not worked out" : M(r.interestMinor)}</dd></div>
                </dl>
                {s !== "minimum" && r.order.length > 0 && <div className="mt-3"><p className="text-sm font-bold">Extra money goes to, in order:</p><ol className="list-decimal pl-5 text-sm text-ink-soft">{r.order.map((id) => <li key={id}>{name(id)}</li>)}</ol></div>}
                {r.months !== null && <ul className="mt-3 space-y-1 text-sm text-ink-soft">{r.debts.map((x) => <li key={x.id}>{x.name}: cleared in {lengthLabel(x.paidOffMonth)}</li>)}</ul>}
              </li>); })}
          </ul>
          {extra > 0 && c.results.minimum.months !== null && c.results.avalanche.months !== null && (
            <p className="mt-4 text-ink-soft">With {M(extra, "font-bold text-ink")} extra a month, highest-interest-first would finish about <strong className="text-ink">{lengthLabel(c.monthsSaved)}</strong> sooner and cost about {M(c.savedInterestMinor, "font-bold text-ink")} less interest than regular payments alone. Smallest-first can feel more motivating even when it costs a bit more, so pick what you will stick with.</p>
          )}
          <section className="card mt-5" aria-labelledby="assume">
            <h2 id="assume" className="mb-2 text-xl font-bold">What these plans assume</h2>
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              <li>Your interest rates stay fixed, and interest is charged monthly at the yearly rate divided by 12. Floating-rate loans may change.</li>
              <li>You pay every regular payment on time and borrow nothing new.</li>
              <li>When one debt is cleared, its regular payment moves to the next one (except in the first plan).</li>
              <li>No fees, part-payment charges or taxes are included. Some lenders charge for early repayment, so check yours first.</li>
              <li>Figures come from the balances and rates you typed in. Real statements may differ by a little.</li>
            </ul>
            <p className="mt-2 text-sm text-ink-soft">The sums are done by fixed rules, not by AI. This is a planning aid, not financial advice.</p>
          </section>
        </>
      )}
    </>
  );
}
