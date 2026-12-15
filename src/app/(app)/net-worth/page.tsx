import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { netWorth, saveSnapshot, snapshots, type NetWorthLine } from "@/server/networth";
import { EmptyState, Money, Notice, PageHeader } from "@/ui/bits";
import { SimulatedBadge } from "@/ui/simulated";
import { formatDay } from "@/ui/format";
import { KIND_LABEL } from "@/domain/types";

export const metadata: Metadata = { title: "Net worth" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await requireCtx();
  const nw = netWorth(ctx);
  const { locale, currency } = ctx.household;
  if (nw.assets.length + nw.liabilities.length > 0) saveSnapshot(ctx, nw);
  const snaps = snapshots(ctx);
  const M = (n: number, c = "") => <Money minor={n} currency={currency} locale={locale} className={c} />;
  const rows = (items: NetWorthLine[]) => items.map((l) => (
    <li key={l.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="min-w-0"><span className="font-bold">{l.redacted ? "An account shared as a total" : l.name}</span>
        <span className="block text-sm text-ink-soft">{l.kind === "debt" ? "Typed-in loan or debt" : KIND_LABEL[l.kind]}{l.simulated ? " " : ""}{l.simulated && <SimulatedBadge />}{l.staleDays !== null && l.staleDays > 14 ? `. Balance last confirmed ${l.staleDays} days ago` : ""}</span></span>
      {M(l.minor, "font-bold")}
    </li>));
  const empty = nw.assets.length + nw.liabilities.length === 0;

  return (
    <>
      <PageHeader title="Net worth" subtitle="What you own minus what you owe, from the accounts and loans you can see." action={<Link href="/independence" className="btn btn-secondary btn-small">Independence scenarios</Link>} />
      {empty ? <EmptyState title="Nothing to add up yet" icon="bank" action={<Link href="/accounts/new" className="btn btn-primary">Add an account</Link>}>Add your accounts, and any loans, to see your net worth.</EmptyState> : (
        <>
          <section className="card" aria-labelledby="tot"><h2 id="tot" className="sr-only">Totals</h2>
            <dl className="grid gap-4 sm:grid-cols-3">
              <div><dt className="text-sm text-ink-soft">You own</dt><dd className="font-display text-3xl font-bold text-lagoon-deep">{M(nw.assetsMinor)}</dd></div>
              <div><dt className="text-sm text-ink-soft">You owe</dt><dd className="font-display text-3xl font-bold text-coral-deep">{M(nw.liabilitiesMinor)}</dd></div>
              <div><dt className="text-sm text-ink-soft">Net worth</dt><dd className="font-display text-3xl font-bold">{nw.netMinor < 0 ? "-" : ""}{M(Math.abs(nw.netMinor))}</dd></div>
            </dl>
            <p className="mt-3 text-sm text-ink-soft">These are balances as recorded here: some are imported, some typed in by you, and property or investments are only as current as your last update. Nothing here is a valuation.</p>
          </section>
          {nw.otherCurrency > 0 && <div className="mt-4"><Notice tone="info">{nw.otherCurrency} account{nw.otherCurrency === 1 ? " is" : "s are"} in another currency and left out, because we never add different currencies together.</Notice></div>}
          {nw.debtsAlreadyCounted > 0 && <div className="mt-4"><Notice tone="info">{nw.debtsAlreadyCounted} typed-in loan{nw.debtsAlreadyCounted === 1 ? " is" : "s are"} linked to an account that is already counted, so {nw.debtsAlreadyCounted === 1 ? "it is" : "they are"} not added again.</Notice></div>}
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <section className="card" aria-labelledby="own"><h2 id="own" className="mb-1 text-xl font-bold">What you own</h2><ul className="divide-y divide-line">{nw.assets.length ? rows(nw.assets) : <li className="py-2 text-ink-soft">Nothing yet.</li>}</ul></section>
            <section className="card" aria-labelledby="owe"><h2 id="owe" className="mb-1 text-xl font-bold">What you owe</h2><ul className="divide-y divide-line">{nw.liabilities.length ? rows(nw.liabilities) : <li className="py-2 text-ink-soft">Nothing. Lovely.</li>}</ul></section>
          </div>
          <section className="card mt-5" aria-labelledby="hist"><h2 id="hist" className="mb-1 text-xl font-bold">Over time</h2>
            <p className="mb-2 text-sm text-ink-soft">A snapshot is saved for you on each day you open this page, so the history only goes back to when you started looking.</p>
            {snaps.length < 2 ? <p className="text-ink-soft">Come back on another day to see how it changes.</p> : (
              <div className="overflow-x-auto"><table className="data w-full"><caption className="sr-only">Saved snapshots of net worth</caption>
                <thead><tr><th scope="col" className="text-left">Day</th><th scope="col" className="text-right">You own</th><th scope="col" className="text-right">You owe</th><th scope="col" className="text-right">Net worth</th></tr></thead>
                <tbody>{[...snaps].reverse().map((s) => { const net = s.assets_minor - s.liabilities_minor; return <tr key={s.date}><th scope="row" className="text-left font-bold">{formatDay(s.date, locale, { day: "numeric", month: "short", year: "numeric" })}</th><td className="text-right">{M(s.assets_minor)}</td><td className="text-right">{M(s.liabilities_minor)}</td><td className="text-right">{net < 0 ? "-" : ""}{M(Math.abs(net))}</td></tr>; })}</tbody></table></div>)}
          </section>
        </>
      )}
    </>
  );
}
