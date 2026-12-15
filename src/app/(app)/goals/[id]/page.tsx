import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { goalWithProgress, listContributions } from "@/server/goals";
import { NotFoundError } from "@/server/accounts";
import { todayIn } from "@/domain/dates";
import { REPEAT_LABEL } from "@/domain/goals";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { Money, Notice, PageHeader } from "@/ui/bits";
import { Bar, PACE, PacePill } from "@/ui/goal-bits";
import { formatDay } from "@/ui/format";
import { archiveGoalAction, deleteGoalAction, removeEntryAction } from "@/app/actions/goals";
import { Comments } from "@/ui/comments";
import { MoneyForm, NextRoundForm, TotalForm } from "./forms";

export const metadata: Metadata = { title: "Goal" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const sp = await searchParams;
  const today = todayIn(ctx.household.time_zone);
  let g; try { g = goalWithProgress(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  const entries = listContributions(ctx, id);
  const notice = NOTICES[first(sp.notice) ?? ""];
  const { locale } = ctx.household;
  const M = (minor: number, c = "") => <Money minor={minor} currency={g.currency} locale={locale} className={c} />;
  const day = (d: string) => formatDay(d, locale, { day: "numeric", month: "short", year: "numeric" });
  const p = g.progress, cov = g.coverage;
  const pct = g.kind === "emergency" ? (cov?.targetMinor ? Math.floor((g.saved_minor / cov.targetMinor) * 100) : 0) : p?.percent ?? 0;

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader back={{ href: g.archived ? "/goals?archived=1" : "/goals", label: "Goals" }} title={g.name}
        subtitle={[g.kind === "emergency" ? "Emergency fund" : g.kind === "sinking_fund" ? "Known expense" : "Goal", g.visibility === "private" ? "Only you can see this" : `Added by ${g.creator_name}`, g.account_name ? `Kept in ${g.account_name}` : null, g.archived ? "Archived" : null].filter(Boolean).join(". ") + "."}
        action={g.canEdit && !g.archived ? <Link href={`/goals/${id}/edit`} className="btn btn-secondary">Edit</Link> : undefined} />

      <section className="card" aria-labelledby="progress">
        <h2 id="progress" className="sr-only">Progress</h2>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="font-display text-4xl font-bold text-ink">{M(g.saved_minor)}</p>
          {p ? <PacePill state={p.state} /> : cov && <span className="font-bold text-ink-soft">{cov.months != null ? `${cov.months} of ${cov.targetMonths} months covered` : "Needs a monthly spending figure"}</span>}
        </div>
        <div className="my-3"><Bar percent={pct} label={`${g.name}: ${pct}% of the way`} cls={p ? PACE[p.state].bar : "bg-lagoon"} /></div>
        {p && (
          <dl className="grid gap-3 sm:grid-cols-3">
            <div><dt className="text-sm text-ink-soft">Target</dt><dd className="font-bold">{M(p.targetMinor)}{g.target_date && <span className="block text-sm font-normal text-ink-soft">by {day(g.target_date)}{g.repeat !== "none" ? `, ${REPEAT_LABEL[g.repeat].toLowerCase()}` : ""}</span>}</dd></div>
            <div><dt className="text-sm text-ink-soft">Still to go</dt><dd className="font-bold">{M(p.remainingMinor)}</dd></div>
            <div><dt className="text-sm text-ink-soft">To stay on plan</dt><dd className="font-bold">{p.monthlyNeededMinor !== null && !p.done ? <>{M(p.monthlyNeededMinor)} a month</> : "-"}</dd></div>
          </dl>
        )}
        {p && !p.done && (
          <p className="mt-3 text-ink-soft">
            {p.recentMonthlyMinor > 0 ? <>Over the last 90 days you set aside about {M(p.recentMonthlyMinor, "font-bold text-ink")} a month. {p.projectedDate ? <>If that continues, you would reach the target around <strong className="text-ink">{day(p.projectedDate)}</strong>. This is an estimate based on recent saving, not a promise.</> : null}</> : "Nothing has been set aside in the last 90 days, so we cannot estimate a date yet."}
          </p>
        )}
        {cov && (
          <div className="mt-2 space-y-1 text-ink-soft">
            {cov.targetMinor ? <p>Target: {M(cov.targetMinor, "font-bold text-ink")} ({cov.targetMinor && g.essentials?.minor ? <>{cov.targetMonths} months of {M(g.essentials.minor)}</> : null}). {(cov.gapMinor ?? 0) > 0 ? <>Still to go: {M(cov.gapMinor ?? 0, "font-bold text-ink")}.</> : "You have reached it."}</p> : <p>We need a monthly essential-spending figure to measure this. Add your own figure by editing the goal, or keep recording spending and we will estimate it after a couple of months.</p>}
            {g.essentials?.source === "history" && <p className="text-sm">Estimated from your average essential spending over the last {g.essentials.months} months. This is an estimate, so edit the goal if you know the real figure.</p>}
            {g.essentials?.source === "you" && <p className="text-sm">Using the monthly figure you entered.</p>}
            <p className="text-sm">Many people aim for 3 to 6 months. The right amount depends on your income stability, dependants and other support.</p>
          </div>
        )}
        <p className="mt-3 text-sm text-ink-soft">This is an amount you track here. It is not a separate bank account, and nothing moves between accounts.</p>
      </section>

      {g.canEdit && !g.archived && (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
          <section className="card" aria-labelledby="add"><h2 id="add" className="mb-3 text-xl font-bold">Add or take out</h2><MoneyForm id={id} currency={g.currency} today={today} /></section>
          <section className="card" aria-labelledby="set"><h2 id="set" className="mb-3 text-xl font-bold">Or set the total</h2><TotalForm id={id} currency={g.currency} /></section>
        </div>
      )}
      {g.canEdit && !g.archived && g.kind === "sinking_fund" && g.repeat !== "none" && (
        <section className="card mt-5" aria-labelledby="round"><h2 id="round" className="mb-1 text-xl font-bold">It has been paid</h2><p className="mb-3 text-ink-soft">The next one is due on {g.target_date ? day(g.target_date) : "-"} once you start the next round.</p><NextRoundForm id={id} currency={g.currency} /></section>
      )}

      <section className="card mt-5" aria-labelledby="hist">
        <h2 id="hist" className="mb-3 text-xl font-bold">History</h2>
        {entries.length === 0 ? <p className="text-ink-soft">Nothing recorded yet.</p> : (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><span className="font-bold">{e.amount_minor > 0 ? "Set aside" : "Taken out"}</span> <span className="text-ink-soft">on {day(e.date)}{e.member_name ? ` by ${e.member_name}` : ""}{e.note ? `. ${e.note}` : ""}</span></span>
                <span className="flex items-center gap-3"><Money minor={e.amount_minor} currency={g.currency} locale={locale} className={e.amount_minor > 0 ? "font-bold text-lagoon-deep" : "font-bold text-coral-deep"} signed />
                  {g.canEdit && <form action={removeEntryAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="entry" value={e.id} /><button className="btn btn-quiet text-sm" aria-label={`Remove entry from ${day(e.date)}`}>Remove</button></form>}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Comments ctx={ctx} type="goal" id={id} />

      {g.canEdit && (
        <section className="mt-5 flex flex-wrap gap-3">
          <form action={archiveGoalAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="archive" value={g.archived ? "0" : "1"} /><button className="btn btn-secondary">{g.archived ? "Restore" : "Archive"}</button></form>
          <details className="rounded-2xl border border-line px-3 py-1"><summary className="cursor-pointer font-bold text-coral-deep">Delete this goal</summary>
            <form action={deleteGoalAction} className="py-2"><input type="hidden" name="id" value={id} /><p className="mb-2 text-ink-soft">This removes the goal and its history. It cannot be undone.</p><button className="btn btn-danger">Yes, delete it</button></form></details>
        </section>
      )}
    </>
  );
}
