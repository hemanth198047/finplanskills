import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx, canManageHousehold } from "@/server/context";
import { budgetMonth } from "@/server/budgets";
import { isMonth, monthOf, shiftMonth } from "@/domain/budget";
import { todayIn } from "@/domain/dates";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { EmptyState, Money, Notice, PageHeader } from "@/ui/bits";
import { Icon } from "@/ui/icons";

export const metadata: Metadata = { title: "Budgets" };
export const dynamic = "force-dynamic";

const STATE = {
  ok: { label: "On track", cls: "bg-lagoon-wash text-lagoon-deep", bar: "bg-lagoon", icon: "check" as const },
  near: { label: "Getting close", cls: "bg-sun-wash text-[#7a4d00]", bar: "bg-sun-deep", icon: "clock" as const },
  over: { label: "Over budget", cls: "bg-coral-wash text-coral-deep", bar: "bg-coral", icon: "alert" as const },
};

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const today = todayIn(ctx.household.time_zone);
  const raw = first(sp.month) ?? "";
  const month = isMonth(raw) ? raw : monthOf(today);
  const m = budgetMonth(ctx, month, today);
  const { currency, locale } = ctx.household;
  const notice = NOTICES[first(sp.notice) ?? ""];
  const label = (ym: string) => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));
  const q = (ym: string) => `/budgets?month=${ym}`;
  const canEdit = canManageHousehold(ctx.role);
  const money = (minor: number, c = "") => <Money minor={minor} currency={currency} locale={locale} className={c} />;

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader title="Budgets" subtitle="Set a monthly limit for the things you spend on, and see how you are doing."
        action={<span className="flex flex-wrap gap-2"><Link href="/forecast" className="btn btn-secondary">Forecast</Link>{canEdit && <Link href="/budgets/manage" className="btn btn-primary">{m.lines.length ? "Change budgets" : "Set budgets"}</Link>}</span>} />

      <div className="mb-4 flex items-center justify-between gap-3">
        <Link href={q(shiftMonth(month, -1))} className="btn btn-secondary btn-small" aria-label="Previous month"><Icon name="arrowL" size={18} /></Link>
        <h2 className="text-2xl font-bold">{label(month)}</h2>
        <Link href={q(shiftMonth(month, 1))} className="btn btn-secondary btn-small" aria-label="Next month"><Icon name="arrowR" size={18} /></Link>
      </div>

      {m.lines.length === 0 ? (
        <EmptyState title="No budgets yet" icon="list" action={canEdit ? <Link href="/budgets/manage" className="btn btn-primary">Set your first budgets</Link> : undefined}>
          Pick the categories you want to keep an eye on, like groceries or eating out, and give each a monthly amount. We will show how much is left and warn you before you reach the limit.
        </EmptyState>
      ) : (
        <>
          <section className="card mb-5" aria-labelledby="sum">
            <h2 id="sum" className="text-lg font-bold text-ink-soft">All your budgets together</h2>
            <p className="font-display text-4xl font-extrabold tnum">{m.totals.remainingMinor >= 0 ? <>{money(m.totals.remainingMinor)} <span className="text-xl font-bold text-ink-soft">left</span></> : <>{money(-m.totals.remainingMinor, "text-coral-deep")} <span className="text-xl font-bold text-ink-soft">over</span></>}</p>
            <p className="mt-1 text-ink-soft">{money(m.totals.spentMinor, "font-bold")} spent of {money(m.totals.budgetedMinor, "font-bold")} available{m.totals.over ? ` · ${m.totals.over} over` : ""}{m.totals.near ? ` · ${m.totals.near} getting close` : ""}</p>
          </section>

          <ul className="mb-5 space-y-3">
            {m.lines.map((l) => {
              const st = STATE[l.state];
              return (
                <li key={l.id} className="card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xl font-extrabold"><span aria-hidden="true">{l.emoji}</span> {l.name}</h3>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-extrabold ${st.cls}`}><Icon name={st.icon} size={14} />{st.label}</span>
                  </div>
                  <div className="my-3 h-3 overflow-hidden rounded-full bg-paper" role="progressbar" aria-label={`${l.name}: ${l.percentUsed}% used`} aria-valuenow={Math.min(l.percentUsed, 100)} aria-valuemin={0} aria-valuemax={100}>
                    <div className={`h-full rounded-full ${st.bar}`} style={{ width: `${Math.min(l.percentUsed, 100)}%` }} />
                  </div>
                  <p className="flex flex-wrap justify-between gap-2 text-ink-soft">
                    <span>{money(l.spentMinor, "font-bold text-ink")} of {money(l.availableMinor, "font-bold text-ink")} ({l.percentUsed}%)</span>
                    <span>{l.remainingMinor >= 0 ? <>{money(l.remainingMinor, "font-bold text-ink")} left</> : <>{money(-l.remainingMinor, "font-bold text-coral-deep")} over</>}</span>
                  </p>
                  {l.carriedInMinor > 0 && <p className="mt-1 text-sm text-ink-soft">Includes {money(l.carriedInMinor)} carried over from earlier months.</p>}
                  {l.paceMinor !== null && l.state !== "over" && <p className="mt-1 text-sm text-ink-soft">At this pace you would spend about {money(l.paceMinor)} by the end of the month{l.paceMinor > l.availableMinor ? ", which is over the limit" : ""}. This is a rough estimate.</p>}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {(m.unbudgeted.length > 0 || m.uncategorisedMinor > 0) && (
        <section className="card mb-5" aria-labelledby="unb">
          <h2 id="unb" className="mb-1 text-2xl font-bold">Spending outside your budgets</h2>
          <ul className="divide-y divide-line">
            {m.unbudgeted.map((u) => <li key={u.categoryId} className="flex justify-between gap-3 py-2"><span><span aria-hidden="true">{u.emoji}</span> {u.name}</span>{money(u.minor, "font-bold")}</li>)}
            {m.uncategorisedMinor > 0 && <li className="flex justify-between gap-3 py-2"><span>Not in a category yet</span>{money(m.uncategorisedMinor, "font-bold")}</li>}
          </ul>
          {canEdit && <p className="mt-2 text-sm text-ink-soft"><Link href="/budgets/manage" className="font-bold">Add a budget</Link> for any of these.</p>}
        </section>
      )}

      <p className="text-sm text-ink-soft">These figures count spending in accounts you can see, so another member may see different numbers. Refunds reduce spending, and moving money between your own accounts is not spending. Nothing here is a guarantee: it is what has been recorded so far.</p>
    </>
  );
}
