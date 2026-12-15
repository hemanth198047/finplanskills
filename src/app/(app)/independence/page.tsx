import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { netWorth } from "@/server/networth";
import { suggestedFigures } from "@/server/independence";
import { scenarios, rangeLabel, validate, type Assumptions } from "@/domain/independence";
import { parseMoney, currencyExponent, minorToMajor } from "@/domain/money";
import { parsePercentBp, bpToPercent } from "@/domain/percent";
import { first, type SP } from "@/server/period";
import { Money, Notice, PageHeader } from "@/ui/bits";

export const metadata: Metadata = { title: "Independence scenarios" };
export const dynamic = "force-dynamic";

const yrs = (m: number | null) => (m === null ? "More than 80 years" : m === 0 ? "Already there" : `About ${Math.max(1, Math.round(m / 12))} years`);

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const { locale, currency } = ctx.household;
  const nw = netWorth(ctx), hint = suggestedFigures(ctx);
  const fmt = (n: number) => minorToMajor(n, currency).toFixed(currencyExponent(currency));
  const raw = { spend: first(sp.spend) ?? (hint ? fmt(hint.yearlySpendMinor) : ""), have: first(sp.have) ?? (nw.investableMinor > 0 ? fmt(nw.investableMinor) : ""), save: first(sp.save) ?? "0",
    rl: first(sp.rl) ?? "2", rh: first(sp.rh) ?? "6", wl: first(sp.wl) ?? "3", wh: first(sp.wh) ?? "4" };
  const submitted = first(sp.go) === "1";
  const spend = parseMoney(raw.spend, currency), have = parseMoney(raw.have || "0", currency), save = parseMoney(raw.save || "0", currency);
  const rl = parsePercentBp(raw.rl), rh = parsePercentBp(raw.rh), wl = parsePercentBp(raw.wl), wh = parsePercentBp(raw.wh);
  let problem: string | null = null, result: ReturnType<typeof scenarios> | null = null, a: Assumptions | null = null;
  if (submitted) {
    if (!raw.spend.trim()) problem = "Enter your yearly spending first. A rough figure is fine.";
    else if ([spend, have, save, rl, rh, wl, wh].some((x) => x === null)) problem = "Some of the numbers could not be read. Use plain numbers, like 600000 or 5.5.";
    else { a = { annualSpendMinor: spend!, currentMinor: have!, monthlySavingMinor: save!, returnLowBp: rl!, returnHighBp: rh!, withdrawalLowBp: wl!, withdrawalHighBp: wh! }; problem = validate(a); if (!problem) result = scenarios(a); }
  }
  const M = (n: number, c = "") => <Money minor={n} currency={currency} locale={locale} className={c} />;
  const input = (id: string, label: string, val: string, hintText?: string) => (
    <div><label htmlFor={id} className="mb-1 block font-extrabold">{label}</label><input id={id} name={id} inputMode="decimal" autoComplete="off" className="input" defaultValue={val} aria-describedby={hintText ? `${id}-h` : undefined} />{hintText && <p id={`${id}-h`} className="mt-1 text-sm text-ink-soft">{hintText}</p>}</div>);

  return (
    <>
      <PageHeader back={{ href: "/net-worth", label: "Net worth" }} title="Independence scenarios" subtitle="How long might it take until your savings could cover your spending? Nobody can know, so you get a range." />
      <Notice tone="info">This is arithmetic on assumptions you choose, not a forecast and not advice. Markets can do much better or much worse than any range, and spending, tax and prices change. Use it to explore, not to decide.</Notice>
      <form method="get" className="card mt-5 space-y-4">
        <input type="hidden" name="go" value="1" />
        <div className="grid gap-4 sm:grid-cols-3">
          {input("spend", `Yearly spending (${currency})`, raw.spend, hint ? `Estimated from your last ${hint.months} months of spending. Change it freely.` : "What you would need to spend in a year.")}
          {input("have", `Saved and invested now (${currency})`, raw.have, nw.investableMinor > 0 ? "Starts from your cash, bank, deposit and investment balances. Edit if some is for other uses." : undefined)}
          {input("save", `Added each month (${currency})`, raw.save, hint ? `Recent average left over: ${hint.monthlyLeftOverMinor < 0 ? "none" : fmt(hint.monthlyLeftOverMinor)}.` : undefined)}
        </div>
        <fieldset><legend className="mb-1 font-extrabold">Yearly return after inflation (%)</legend>
          <div className="grid gap-4 sm:grid-cols-2">{input("rl", "Cautious", raw.rl)}{input("rh", "Optimistic", raw.rh)}</div></fieldset>
        <fieldset><legend className="mb-1 font-extrabold">Share you could safely take out each year (%)</legend>
          <div className="grid gap-4 sm:grid-cols-2">{input("wl", "Cautious", raw.wl)}{input("wh", "Optimistic", raw.wh)}</div></fieldset>
        <button className="btn btn-primary">Show the range</button>
      </form>
      {problem && <div className="mt-4"><Notice tone="warn">{problem}</Notice></div>}
      {result && a && (
        <>
          <section className="card mt-5" aria-labelledby="res">
            <h2 id="res" className="mb-1 text-2xl font-bold">{rangeLabel(result.range)}</h2>
            <p className="text-ink-soft">That is the spread between the cautious and optimistic assumptions you chose. The real answer could fall outside it.</p>
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 [&>*]:min-w-0">
              {result.scenarios.map((s) => (
                <li key={s.name} className="rounded-2xl bg-paper p-4"><h3 className="font-extrabold capitalize">{s.name}</h3>
                  <p className="text-sm text-ink-soft">{s.realReturnBp / 100}% return, {s.withdrawalBp / 100}% taken out</p>
                  <p className="mt-2 text-sm text-ink-soft">Savings needed</p><p className="font-display text-xl font-bold">{M(s.targetMinor)}</p>
                  <p className="mt-2 text-sm text-ink-soft">Time to get there</p><p className="font-bold">{yrs(s.months)}</p></li>))}
            </ul>
          </section>
          <section className="card mt-5" aria-labelledby="grid"><h2 id="grid" className="mb-2 text-xl font-bold">How the answer moves</h2>
            <div className="overflow-x-auto"><table className="data w-full"><caption className="sr-only">Years to reach the savings needed, for different returns and withdrawal rates</caption>
              <thead><tr><th scope="col" className="text-left">Return after inflation</th>{result.grid[0].cells.map((c) => <th key={c.withdrawalBp} scope="col" className="text-right">{c.withdrawalBp / 100}% taken out</th>)}</tr></thead>
              <tbody>{result.grid.map((row) => <tr key={row.returnBp}><th scope="row" className="text-left font-bold">{bpToPercent(row.returnBp)}%</th>{row.cells.map((c) => <td key={c.withdrawalBp} className="text-right">{yrs(c.months)}</td>)}</tr>)}</tbody></table></div>
          </section>
        </>
      )}
      <section className="card mt-5" aria-labelledby="how"><h2 id="how" className="mb-2 text-xl font-bold">What this assumes</h2>
        <ul className="list-disc space-y-1 pl-5 text-ink-soft">
          <li>Everything is in today's money. Returns are after inflation, and the amount you add each month keeps pace with prices.</li>
          <li>Savings needed = yearly spending divided by the share you take out. A lower share means a bigger pot and a safer plan.</li>
          <li>Well-known "safe withdrawal" research (for example Bengen, 1994, in the Journal of Financial Planning, and the 1998 "Trinity study" by Cooley, Hubbard and Walz) looked at US history. It may not fit India or your own situation, which is why a range is used.</li>
          <li>Not included: tax, fees, health costs, pensions or other income, big one-off expenses, or changes in how you live.</li>
          <li>The sums use fixed rules, not AI. No date is given on purpose, because no one can promise one.</li>
        </ul>
        <p className="mt-3 text-sm text-ink-soft">This is a planning aid, not financial advice. For decisions that matter, consider a registered adviser. <Link href="/net-worth" className="font-bold">Back to net worth</Link>.</p>
      </section>
    </>
  );
}
