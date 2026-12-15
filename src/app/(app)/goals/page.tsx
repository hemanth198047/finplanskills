import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx, canManageHousehold } from "@/server/context";
import { listGoals, earmarkWarnings } from "@/server/goals";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { EmptyState, Money, Notice, PageHeader } from "@/ui/bits";
import { Bar, PACE, PacePill } from "@/ui/goal-bits";
import { formatDay } from "@/ui/format";
import { Icon } from "@/ui/icons";

export const metadata: Metadata = { title: "Goals" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const { locale, currency } = ctx.household;
  const notice = NOTICES[first(sp.notice) ?? ""];
  const showArchived = first(sp.archived) === "1";
  const goals = listGoals(ctx, { archived: showArchived });
  const warnings = showArchived ? [] : earmarkWarnings(ctx);
  const emergency = goals.filter((g) => g.kind === "emergency");
  const others = goals.filter((g) => g.kind !== "emergency");
  const canAdd = canManageHousehold(ctx.role);
  const M = (minor: number, c = "") => <Money minor={minor} currency={currency} locale={locale} className={c} />;

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader title={showArchived ? "Archived goals" : "Goals"} subtitle="Things you are saving for, money put aside for known expenses, and your emergency cushion."
        action={canAdd && !showArchived ? <Link href="/goals/new" className="btn btn-primary"><Icon name="plus" size={20} />Add a goal</Link> : undefined} />

      {warnings.map((w) => (
        <div key={w.accountId} className="mb-4"><Notice tone="warn"><strong>{w.name}</strong> holds {M(w.balanceMinor)}, but your goals tied to it add up to {M(w.earmarkedMinor)}. Goals are tracked amounts, not separate accounts, so check whether some of that money has been spent.</Notice></div>
      ))}

      {goals.length === 0 ? (
        <EmptyState title={showArchived ? "Nothing archived" : "No goals yet"} icon="sparkle" action={canAdd && !showArchived ? <Link href="/goals/new" className="btn btn-primary">Add your first goal</Link> : undefined}>
          {showArchived ? "Goals you archive are kept here." : "A goal can be a holiday, a laptop, school fees due in a year, or an emergency cushion. Tell us the target and when you need it, and we will work out what to set aside each month."}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {[...emergency, ...others].map((g) => (
            <li key={g.id}>
              <Link href={`/goals/${g.id}`} className="card block no-underline hover:border-violet">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-extrabold text-ink">{g.name}{g.visibility === "private" && <span className="ml-2 text-sm font-bold text-ink-soft">only you</span>}</h2>
                  {g.kind === "emergency" ? (
                    g.coverage?.months != null ? <span className="font-display text-xl font-bold text-ink">{g.coverage.months} <span className="text-base text-ink-soft">of {g.coverage.targetMonths} months</span></span> : <span className="text-sm font-bold text-ink-soft">Needs a spending figure</span>
                  ) : g.progress && <PacePill state={g.progress.state} />}
                </div>
                {g.kind === "emergency" ? (
                  <>
                    <div className="my-3"><Bar percent={g.coverage?.targetMinor ? Math.floor((g.saved_minor / g.coverage.targetMinor) * 100) : 0} label={`${g.name} progress`} cls="bg-lagoon" /></div>
                    <p className="text-ink-soft">{M(g.saved_minor, "font-bold text-ink")} set aside{g.coverage?.targetMinor ? <> of {M(g.coverage.targetMinor, "font-bold text-ink")} for {g.coverage.targetMonths} months of essentials</> : null}</p>
                  </>
                ) : g.progress && (
                  <>
                    <div className="my-3"><Bar percent={g.progress.percent} label={`${g.name}: ${g.progress.percent}% saved`} cls={PACE[g.progress.state].bar} /></div>
                    <p className="flex flex-wrap justify-between gap-2 text-ink-soft"><span>{M(g.progress.savedMinor, "font-bold text-ink")} of {M(g.progress.targetMinor, "font-bold text-ink")} ({g.progress.percent}%)</span>
                      <span>{g.kind === "sinking_fund" ? "Needed " : ""}{g.target_date ? formatDay(g.target_date, locale, { day: "numeric", month: "short", year: "numeric" }) : "No date"}</span></p>
                    {g.progress.monthlyNeededMinor !== null && !g.progress.done && <p className="mt-1 text-sm text-ink-soft">About {M(g.progress.monthlyNeededMinor, "font-bold text-ink")} a month to get there on time.</p>}
                  </>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-5 text-sm text-ink-soft"><Link href={showArchived ? "/goals" : "/goals?archived=1"} className="font-bold">{showArchived ? "Back to your goals" : "See archived goals"}</Link>. Money you set aside here is a tracked amount. It does not move money between accounts. Nothing here is guaranteed.</p>
    </>
  );
}
