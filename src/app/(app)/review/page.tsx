import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { buildReview, lastFullMonth, canReflect, ReviewError } from "@/server/review";
import { todayIn } from "@/domain/dates";
import { isMonth, monthOf, shiftMonth } from "@/domain/budget";
import { first, type SP } from "@/server/period";
import { Money, Notice, PageHeader } from "@/ui/bits";
import { formatDay } from "@/ui/format";
import { deleteNoteAction } from "@/app/actions/collab";
import { NoteForm } from "./note-form";
import { NOTE_LABELS } from "./labels";

export const metadata: Metadata = { title: "Monthly review" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const { locale, currency } = ctx.household, today = todayIn(ctx.household.time_zone);
  const asked = first(sp.month);
  const month = asked && isMonth(asked) && asked <= monthOf(today) ? asked : lastFullMonth(today);
  let r; try { r = buildReview(ctx, month, today); } catch (e) { if (e instanceof ReviewError) return <Notice tone="warn">{e.message}</Notice>; throw e; }
  const M = (n: number, c = "") => <Money minor={n} currency={currency} locale={locale} className={c} />;
  const label = formatDay(`${month}-15`, locale, { month: "long", year: "numeric" });
  const prevLabel = formatDay(`${shiftMonth(month, -1)}-15`, locale, { month: "long" });
  const canNext = shiftMonth(month, 1) <= monthOf(today);
  const diff = (a: number, b: number) => (b === 0 ? "" : ` (${a >= b ? "+" : "-"}${Math.round((Math.abs(a - b) / b) * 100)}% on ${prevLabel})`);

  return (
    <>
      <PageHeader title={`Review: ${label}`} subtitle={r.inProgress ? "This month is still going, so these are the numbers so far." : "A calm look back, done together. No grades, just what happened."}
        action={<span className="flex gap-2"><Link href={`/review?month=${shiftMonth(month, -1)}`} className="btn btn-secondary btn-small" aria-label="Previous month">Earlier</Link>{canNext && <Link href={`/review?month=${shiftMonth(month, 1)}`} className="btn btn-secondary btn-small" aria-label="Next month">Later</Link>}</span>} />
      <p className="mb-4 text-sm text-ink-soft">Built from what you can see. Another member with different access may see different figures. Transfers between your own accounts are not counted.</p>

      <section className="card" aria-labelledby="money">
        <h2 id="money" className="mb-3 text-2xl font-bold">Money in and out</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          <div><dt className="text-sm text-ink-soft">Money in</dt><dd className="font-display text-2xl font-bold text-lagoon-deep">{M(r.flow.inMinor)}</dd><dd className="text-sm text-ink-soft">{diff(r.flow.inMinor, r.prevFlow.inMinor).trim()}</dd></div>
          <div><dt className="text-sm text-ink-soft">Money out</dt><dd className="font-display text-2xl font-bold text-coral-deep">{M(r.flow.outMinor)}</dd><dd className="text-sm text-ink-soft">{diff(r.flow.outMinor, r.prevFlow.outMinor).trim()}</dd></div>
          <div><dt className="text-sm text-ink-soft">{r.flow.netMinor >= 0 ? "Left over" : "Spent more than came in"}</dt><dd className="font-display text-2xl font-bold">{M(Math.abs(r.flow.netMinor))}</dd></div>
        </dl>
        {r.categories.length > 0 && (
          <div className="mt-4"><h3 className="mb-1 font-extrabold">Where it went</h3>
            <ul className="divide-y divide-line">{r.categories.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{c.emoji} {c.name}</span><span>{M(c.minor, "font-bold")}<span className="ml-2 text-sm text-ink-soft">{c.prevMinor ? `${prevLabel}: ` : "Not in " + prevLabel}{c.prevMinor ? M(c.prevMinor) : ""}</span></span></li>))}</ul></div>
        )}
        {r.uncategorised > 0 && <p className="mt-3 text-sm text-ink-soft">{r.uncategorised} transactions have no category yet. <Link href="/transactions?cat=none" className="font-bold">Add categories</Link>.</p>}
      </section>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <section className="card" aria-labelledby="bud"><h2 id="bud" className="mb-2 text-xl font-bold">Budgets</h2>
          {!r.budgets ? <p className="text-ink-soft">No budgets set. <Link href="/budgets/manage" className="font-bold">Set some</Link> to see how the month went against them.</p> : (
            <><p className="text-ink-soft">{M(r.budgets.spent, "font-bold text-ink")} spent of {M(r.budgets.budgeted, "font-bold text-ink")} budgeted.</p>
              {r.budgets.over.length === 0 ? <p className="mt-1 text-ink-soft">Nothing went over budget.</p> : <ul className="mt-2 space-y-1">{r.budgets.over.map((o) => <li key={o.name}>{o.emoji} {o.name}: {M(o.spentMinor, "font-bold")} against {M(o.budgetMinor)}</li>)}</ul>}</>)}
        </section>
        <section className="card" aria-labelledby="bil"><h2 id="bil" className="mb-2 text-xl font-bold">Bills</h2>
          {r.bills.total === 0 ? <p className="text-ink-soft">No bills were due this month.</p> : <p className="text-ink-soft">{r.bills.total} due: {r.bills.paid} paid{r.bills.skipped ? `, ${r.bills.skipped} skipped` : ""}{r.bills.overdue ? `, ${r.bills.overdue} not marked paid` : ""}{r.bills.open ? `, ${r.bills.open} still to come` : ""}. <Link href="/bills" className="font-bold">Open bills</Link></p>}
        </section>
        <section className="card" aria-labelledby="gl"><h2 id="gl" className="mb-2 text-xl font-bold">Goals</h2>
          {r.goals.length === 0 ? <p className="text-ink-soft">No money was set aside this month.</p> : <ul className="space-y-1">{r.goals.map((g) => <li key={g.id}><Link href={`/goals/${g.id}`} className="font-bold">{g.name}</Link>: {g.addedMinor >= 0 ? "set aside " : "took out "}{M(Math.abs(g.addedMinor), "font-bold")}. Now {M(g.savedMinor)}.{g.done ? " Reached." : ""}</li>)}</ul>}
        </section>
        <section className="card" aria-labelledby="db"><h2 id="db" className="mb-2 text-xl font-bold">Loans and debts</h2>
          {r.debts.length === 0 ? <p className="text-ink-soft">No balance changes were recorded.</p> : <ul className="space-y-1">{r.debts.map((d) => <li key={d.id}><Link href={`/debts/${d.id}`} className="font-bold">{d.name}</Link>: {M(d.startMinor)} to {M(d.endMinor)} ({d.endMinor < d.startMinor ? "down" : "up"} {M(Math.abs(d.endMinor - d.startMinor))}). Balances are the ones you entered.</li>)}</ul>}
        </section>
      </div>

      <section className="card mt-5" aria-labelledby="notes">
        <h2 id="notes" className="mb-1 text-2xl font-bold">Our notes</h2>
        <p className="mb-3 text-sm text-ink-soft">Shared with everyone in the household.</p>
        {(Object.keys(NOTE_LABELS) as (keyof typeof NOTE_LABELS)[]).map((k) => {
          const items = r.notes.filter((n) => n.kind === k);
          return <div key={k} className="mb-3"><h3 className="font-extrabold">{NOTE_LABELS[k]}</h3>
            {items.length === 0 ? <p className="text-sm text-ink-soft">Nothing yet.</p> : <ul className="divide-y divide-line">{items.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-3 py-2"><p className="min-w-0 break-words"><span className="font-bold">{n.member_name}:</span> {n.body}</p>
                {n.mine && <form action={deleteNoteAction}><input type="hidden" name="note" value={n.id} /><button className="btn btn-quiet text-sm" aria-label="Delete your note">Delete</button></form>}</li>))}</ul>}</div>;
        })}
        {canReflect(ctx.role) ? <NoteForm month={month} /> : <p className="text-sm text-ink-soft">Adults and teenagers can add notes.</p>}
      </section>
      <p className="mt-4 text-sm text-ink-soft">Looking for ideas? <Link href="/suggestions" className="font-bold">See ideas for you</Link>.</p>
    </>
  );
}
