import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx, canManageHousehold } from "@/server/context";
import { listDebts, debtSummary } from "@/server/debts";
import { DEBT_KINDS } from "@/server/debt-labels";
import { todayIn } from "@/domain/dates";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { EmptyState, Money, Notice, PageHeader } from "@/ui/bits";
import { formatDay } from "@/ui/format";
import { Icon } from "@/ui/icons";

export const metadata: Metadata = { title: "Debts" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const { locale, currency } = ctx.household;
  const today = todayIn(ctx.household.time_zone);
  const archived = first(sp.archived) === "1";
  const notice = NOTICES[first(sp.notice) ?? ""];
  const debts = listDebts(ctx, { archived });
  const sum = debtSummary(ctx, today);
  const M = (n: number, c = "") => <Money minor={n} currency={currency} locale={locale} className={c} />;
  const canAdd = canManageHousehold(ctx.role);

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader title={archived ? "Archived debts" : "Loans and debts"} subtitle="Home, car and personal loans, EMIs and card balances, in one calm place."
        action={canAdd && !archived ? <Link href="/debts/new" className="btn btn-primary"><Icon name="plus" size={20} />Add one</Link> : undefined} />
      {!archived && sum.count > 0 && (
        <section className="card mb-4" aria-label="Summary">
          <dl className="grid gap-4 sm:grid-cols-3">
            <div><dt className="text-sm text-ink-soft">Still owed</dt><dd className="font-display text-3xl font-bold text-ink">{M(sum.totalMinor)}</dd></div>
            <div><dt className="text-sm text-ink-soft">Regular payments each month</dt><dd className="font-display text-3xl font-bold text-ink">{M(sum.monthlyMinor)}</dd></div>
            <div className="flex items-end"><Link href="/debts/plan" className="btn btn-primary">See payoff plans</Link></div>
          </dl>
          <p className="mt-3 text-sm text-ink-soft">These figures are the ones you typed in, so they are only as fresh as the date shown on each loan.</p>
        </section>
      )}
      {sum.stuck.length > 0 && !archived && <div className="mb-4"><Notice tone="warn">At least one payment is smaller than the interest added each month, so that balance will not go down on its own. The payoff plans page shows what extra money would change.</Notice></div>}
      {debts.length === 0 ? (
        <EmptyState title={archived ? "Nothing archived" : "No loans or debts added"} icon="bank" action={canAdd && !archived ? <Link href="/debts/new" className="btn btn-primary">Add a loan</Link> : undefined}>
          {archived ? "Anything you archive is kept here." : "Add a loan or card balance to see how long it will take to clear and what extra payments would change. You type in the figures, so nothing is shared with your lender."}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {debts.map((d) => (
            <li key={d.id}><Link href={`/debts/${d.id}`} className="card block no-underline hover:border-violet">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold text-ink">{d.name}{d.visibility === "private" && <span className="ml-2 text-sm font-bold text-ink-soft">only you</span>}</h2>
                <span className="font-display text-xl font-bold text-ink">{M(d.balance_minor)}</span>
              </div>
              <p className="text-ink-soft">{DEBT_KINDS[d.kind]}{d.lender ? `, ${d.lender}` : ""}. {d.rate_bp / 100}% a year. {M(d.payment_minor, "font-bold text-ink")} a month{d.due_day ? `, due on day ${d.due_day}` : ""}.</p>
              <p className="text-sm text-ink-soft">Balance as of {formatDay(d.balance_as_of, locale, { day: "numeric", month: "short", year: "numeric" })}, entered by you.</p>
            </Link></li>
          ))}
        </ul>
      )}
      <p className="mt-5 text-sm text-ink-soft"><Link href={archived ? "/debts" : "/debts?archived=1"} className="font-bold">{archived ? "Back to your debts" : "See archived"}</Link>. This is a planning aid, not financial advice.</p>
    </>
  );
}
