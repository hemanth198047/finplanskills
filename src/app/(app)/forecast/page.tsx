import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { buildForecast } from "@/server/forecast";
import { CAUTIOUS, type Shortfall } from "@/domain/forecast";
import { currencyExponent, minorToMajor, parseMoney } from "@/domain/money";
import { first, type SP } from "@/server/period";
import { EmptyState, Notice, PageHeader, ProvenanceBadge } from "@/ui/bits";
import { ForecastChart } from "@/ui/forecast-chart";
import { SimulatedBadge } from "@/ui/simulated";
import { formatDay } from "@/ui/format";
import { formatMoney } from "@/domain/money";

export const metadata: Metadata = { title: "Forecast" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const { currency, locale } = ctx.household;
  const days = Number(first(sp.days)) || 30;
  const dailyRaw = first(sp.daily), keepRaw = first(sp.keep);
  const daily = dailyRaw ? parseMoney(dailyRaw, currency) : null;
  const keep = keepRaw ? parseMoney(keepRaw, currency) : null;
  const f = buildForecast(ctx, { days, dailyOverrideMinor: daily, keepMinor: keep ?? 0 });
  const M = (n: number) => formatMoney(n, currency, locale);
  const D = (iso: string) => formatDay(iso, locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const major = (n: number) => minorToMajor(n, currency).toFixed(currencyExponent(currency));

  if (f.accountCount === 0) {
    return (<><PageHeader title="Forecast" /><EmptyState title="Add a cash, bank or savings account first" icon="bank" action={<Link href="/accounts/new" className="btn btn-primary">Add an account</Link>}>The forecast starts from the money you have today in those accounts.</EmptyState></>);
  }

  const why = (s: Shortfall) => (
    <ul className="mt-2 list-disc space-y-1 pl-5">
      <li>From today to {D(s.date)} ({s.daysUntil} day{s.daysUntil === 1 ? "" : "s"}): about <strong>{M(s.billsMinor)}</strong> is due in bills{s.biggestBills.length > 0 && <> (largest: {s.biggestBills.map((b) => `${b.label} ${M(b.amountMinor)}`).join(", ")})</>}, about <strong>{M(s.everydayMinor)}</strong> is assumed for everyday spending, and <strong>{M(s.incomeMinor)}</strong> of income is expected.</li>
      <li>At its lowest, on {D(s.lowestDate)}, the balance is <strong>{M(s.lowestMinor)}</strong>{s.gapMinor > 0 && <>, which is <strong>{M(s.gapMinor)}</strong> short of {s.kind === "zero" ? "zero" : "the level you want to keep"}</>}.</li>
      {s.nextIncomeAfter && <li>{s.nextIncomeAfter.label} ({M(s.nextIncomeAfter.amountMinor)}) is expected on {D(s.nextIncomeAfter.date)}, which is after this dip.</li>}
    </ul>
  );

  const e = f.shortfallExpected, c = f.shortfallCautious;
  const weekly = f.expected.points.filter((_, i) => i % 7 === 0 || i === f.expected.points.length - 1);
  const dailySrc = f.daily.source === "override" ? "You set this." : f.daily.source === "history"
    ? `Estimated from the last ${f.daily.windowDays} days: ${M(f.daily.spentMinor)} spent${f.daily.linkedMinor > 0 ? `, leaving out ${M(f.daily.linkedMinor)} you linked to bills` : ""}.`
    : `Not enough history to estimate (${f.daily.windowDays} day${f.daily.windowDays === 1 ? "" : "s"}, and at least 14 are needed), so it is set to zero. Enter your own number below.`;

  return (
    <>
      <PageHeader title="Forecast" subtitle={`Where your cash, bank and savings balance could be over the next ${f.days} days, based on your bills, expected income and everyday spending.`}
        action={<span className="flex items-center gap-2">{f.includesSimulated && <SimulatedBadge />}</span>} />

      {e ? (
        <Notice tone="error"><strong>Heads up.</strong> On the expected path your balance goes below {e.kind === "zero" ? "zero" : "your level"} on {D(e.date)}.{why(e)}</Notice>
      ) : c ? (
        <Notice tone="warn"><strong>Worth watching.</strong> Expected spending keeps you above {f.keepMinor > 0 ? "your level" : "zero"}, but if spending and estimates run higher (the cautious path) your balance goes below {c.kind === "zero" ? "zero" : "your level"} on {D(c.date)}.{why(c)}</Notice>
      ) : (
        <Notice tone="success"><strong>Looks fine for now.</strong> On both paths your balance stays {f.keepMinor > 0 ? "above your level" : "above zero"} for the next {f.days} days. The lowest expected point is {M(f.expected.lowest.balanceMinor)} on {D(f.expected.lowest.date)}.</Notice>
      )}

      <section className="card my-5" aria-labelledby="chart">
        <h2 id="chart" className="mb-2 text-2xl font-bold">Your balance, day by day</h2>
        <p className="mb-3 text-ink-soft">Today you have <strong className="text-ink">{M(f.startBalanceMinor)}</strong> across {f.accountCount} account{f.accountCount === 1 ? "" : "s"}. By day {f.days} the expected path ends at <strong className="text-ink">{M(f.expected.endMinor)}</strong> and the cautious path at <strong className="text-ink">{M(f.cautious.endMinor)}</strong>.</p>
        <ForecastChart expected={f.expected} cautious={f.cautious} keepMinor={f.keepMinor} fmt={M} />
        {f.expected.points.every((p, i) => p.balanceMinor === f.cautious.points[i].balanceMinor) && <p className="mt-2 text-sm text-ink-soft">The two paths are the same, so only one line shows. Nothing here is estimated or varies, so the cautious assumptions change nothing.</p>}
        <details className="mt-3">
          <summary className="cursor-pointer font-bold">See the numbers</summary>
          <div className="mt-2 overflow-x-auto"><table className="data">
            <caption className="sr-only">Projected balance each week</caption>
            <thead><tr><th scope="col">Date</th><th scope="col" className="text-right">Expected</th><th scope="col" className="text-right">Cautious</th></tr></thead>
            <tbody>{weekly.map((p, i) => <tr key={p.date}><td>{D(p.date)}</td><td className="text-right">{M(p.balanceMinor)}</td><td className="text-right">{M(f.cautious.points[f.expected.points.indexOf(p)].balanceMinor)}</td></tr>)}</tbody>
          </table></div>
        </details>
      </section>

      <section className="card mb-5" aria-labelledby="whatif">
        <h2 id="whatif" className="mb-2 text-2xl font-bold">Try a what-if</h2>
        <form method="get" className="grid gap-4 sm:grid-cols-4 sm:items-end">
          <label className="block"><span className="mb-1 block font-extrabold">Look ahead</span>
            <select name="days" defaultValue={String(f.days)} className="input">{[30, 60, 90].map((d) => <option key={d} value={d}>{d} days</option>)}</select></label>
          <label className="block"><span className="mb-1 block font-extrabold">Everyday spending a day</span>
            <input name="daily" inputMode="decimal" defaultValue={f.daily.source === "override" ? major(f.daily.minor) : ""} placeholder={major(f.daily.minor)} className="input" /></label>
          <label className="block"><span className="mb-1 block font-extrabold">Keep above</span>
            <input name="keep" inputMode="decimal" defaultValue={f.keepMinor ? major(f.keepMinor) : ""} placeholder="0" className="input" /></label>
          <button className="btn btn-primary">Update</button>
        </form>
        <p className="mt-2 text-sm text-ink-soft">Nothing here is saved. It only changes this page.</p>
      </section>

      <section className="card mb-5" aria-labelledby="assume">
        <h2 id="assume" className="mb-2 text-2xl font-bold">What this is based on</h2>
        <ul className="space-y-3">
          <li><strong>Starting balance.</strong> {M(f.startBalanceMinor)} in cash, bank and savings accounts you can see. <ProvenanceBadge kind="user_entered" label="As recorded in your accounts" />{f.includesSimulated && <> Some of it is simulated data.</>}</li>
          <li><strong>Bills and income.</strong> {f.events.length === 0 ? "None are scheduled in this period." : `${f.events.length} dated item${f.events.length === 1 ? "" : "s"} from your Bills page. Overdue ones are assumed to be paid today.`} {!f.hasIncome && <>No expected income is added, so the forecast only goes down. <Link href="/bills/new" className="font-bold">Add your salary</Link> for a realistic picture.</>}</li>
          <li><strong>Everyday spending.</strong> About {M(f.daily.minor)} a day. {f.daily.source === "history" ? <ProvenanceBadge kind="estimated" /> : f.daily.source === "override" ? <ProvenanceBadge kind="user_entered" label="Set by you" /> : <span className="badge badge-estimate">Not set</span>} {dailySrc}</li>
          <li><strong>The cautious path</strong> assumes everyday spending is {Math.round((CAUTIOUS.spend - 1) * 100)}% higher, bills marked as estimates are {Math.round((CAUTIOUS.estimatedBill - 1) * 100)}% higher, and estimated income is {Math.round((1 - CAUTIOUS.estimatedIncome) * 100)}% lower.</li>
          {f.leftOut.length > 0 && <li><strong>Left out.</strong> {f.leftOut.map((l) => l.label).join(", ")} {f.leftOut.length === 1 ? "is" : "are"} paid from a card, so {f.leftOut.length === 1 ? "it is" : "they are"} not taken from this balance until the card is paid.</li>}
          <li><strong>Not included.</strong> Savings goals, loan payoff plans, and anything you have not added. This is an estimate, not a promise.</li>
        </ul>
      </section>

      <section className="card" aria-labelledby="events">
        <h2 id="events" className="mb-1 text-2xl font-bold">Dated items in this period</h2>
        {f.events.length === 0 ? <p className="text-ink-soft">Nothing is scheduled.</p> : (
          <ul className="divide-y divide-line">{[...f.events].sort((a, b) => a.date.localeCompare(b.date)).map((ev, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-2"><span><span className="font-bold">{ev.label}</span> <span className="text-sm text-ink-soft">{ev.date <= f.today ? "overdue, assumed today" : D(ev.date)}{ev.estimate ? " · estimate" : ""}</span></span>
              <span className={`font-bold tnum ${ev.amountMinor > 0 ? "money-in" : "money-out"}`}>{ev.amountMinor > 0 ? "+" : "-"}{M(Math.abs(ev.amountMinor))}</span></li>))}</ul>
        )}
      </section>
    </>
  );
}
