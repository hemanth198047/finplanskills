import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { buildDashboard, STALE_AFTER_DAYS } from "@/server/dashboard";
import { resolvePeriod, first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { Money, Notice, ProvenanceBadge, EmptyState } from "@/ui/bits";
import { listAccounts } from "@/server/accounts";
import { dueSummary } from "@/server/bills";
import { budgetMonth } from "@/server/budgets";
import { buildForecast } from "@/server/forecast";
import { listGoals } from "@/server/goals";
import { debtSummary } from "@/server/debts";
import { suggestionsFor } from "@/server/suggestions";
import { alertsFor } from "@/server/alerts";
import { getLang } from "@/server/lang";
import { t } from "@/i18n";
import { Bar, PACE } from "@/ui/goal-bits";
import { StatusPill } from "@/ui/bill-bits";
import { formatDay } from "@/ui/format";
import { Icon } from "@/ui/icons";
import { InOutBars, CategoryBars, DailyColumns } from "@/ui/charts";
import { PeriodNav } from "@/ui/period-nav";
import { periodLabel, relativeDays } from "@/ui/format";
import { KIND_LABEL, type AccountKind } from "@/domain/types";

export const metadata: Metadata = { title: "Home" };
export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const lang = await getLang();
  const sp = await searchParams;
  const { kind, period, prev, next } = resolvePeriod(sp, ctx.household.time_zone);
  const d = buildDashboard(ctx, period, prev);
  const { currency, locale } = { currency: ctx.household.currency, locale: ctx.household.locale };
  const notice = NOTICES[first(sp.notice) ?? ""];
  const firstName = ctx.userName.split(" ")[0];
  const m = (minor: number, extra = {}) => <Money minor={minor} currency={currency} locale={locale} {...extra} />;
  const due = dueSummary(ctx, 14);
  const bm = budgetMonth(ctx, d.today.slice(0, 7), d.today);
  const fc = buildForecast(ctx, { days: 30 }, d.today);
  const goals = listGoals(ctx, {}, d.today).slice(0, 3);
  const debts = debtSummary(ctx, d.today);
  const alerts = alertsFor(ctx, d.today);
  const ideas = suggestionsFor(ctx, d.today).slice(0, 2);
  const hasSimulated = listAccounts(ctx).some((a) => a.simulated);
  const outDiff = d.flow.out_minor - d.prevFlow.out_minor;

  if (!d.has_accounts) {
    return (
      <>
        <h1 className="mb-6 text-4xl font-bold">Hello, {firstName}</h1>
        <EmptyState title="Add your first account" icon="bank" action={<Link href="/accounts/new" className="btn btn-primary">Add an account</Link>}>
          A bank account, wallet or card is enough to begin. You enter today&apos;s balance, then add transactions as they happen. Nothing is connected to your bank automatically yet, so you stay in control.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <h1 className="mb-4 text-3xl font-bold sm:text-4xl">Hello, {firstName}</h1>
      <PeriodNav base="/dashboard" kind={kind} period={period} prev={prev} next={next} locale={locale} />

      <section className="sunrise" aria-labelledby="avail">
        <h2 id="avail" className="pr-20 text-lg font-bold text-white/85 sm:pr-0">Across your cash, bank and savings accounts</h2>
        <p className="font-display mt-1 text-5xl font-extrabold text-sun sm:text-6xl tnum">{m(d.liquid_minor)}</p>
        <p className="mt-3 max-w-md text-white/90">
          This adds up the balances you can see, as of the last time each was confirmed.
          {d.owed_on_cards_minor < 0 && <> Your cards show <strong className="tnum">{m(Math.abs(d.owed_on_cards_minor))}</strong> still to pay.</>}
        </p>
        <p className="mt-3 text-sm text-white/85">
          {due.count === 0
            ? "No bills are overdue or due in the next 14 days."
            : <>Bills overdue or due in the next 14 days: <strong className="tnum">{m(due.totalMinor)}</strong>{due.hasEstimate ? " (some are estimates)" : ""}. After those, about <strong className="tnum">{m(d.liquid_minor - due.totalMinor)}</strong> would be left. <Link href="/forecast" className="font-bold underline">See the forecast</Link>.</>}
        </p>
      </section>

      {hasSimulated && <div className="mt-4"><Notice tone="info">Some accounts here hold simulated data from a practice connection. Those numbers are made up and are included in these totals.</Notice></div>}
      {d.mixed_currency && <div className="mt-4"><Notice tone="info">Some accounts use another currency. Totals here include only {currency} accounts, so different currencies are never added together.</Notice></div>}

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <section className="card" aria-labelledby="flow">
          <h2 id="flow" className="mb-4 text-2xl font-bold">Money in and out</h2>
          <InOutBars inMinor={d.flow.in_minor} outMinor={d.flow.out_minor} currency={currency} locale={locale} />
          <p className="mt-4 text-ink-soft">
            {d.flow.in_minor === 0 && d.flow.out_minor === 0
              ? `Nothing recorded for ${periodLabel(period, locale)} yet.`
              : <>That leaves <strong className={d.flow.net_minor >= 0 ? "money-in" : "money-out"}>{m(d.flow.net_minor, { signed: true })}</strong> {d.flow.net_minor >= 0 ? "set aside" : "more going out than coming in"} this period.
                {d.prevFlow.out_minor > 0 && <> Spending was {outDiff === 0 ? "the same as" : <>{m(Math.abs(outDiff))} {outDiff > 0 ? "higher than" : "lower than"}</>} the period before.</>}</>}
          </p>
          <p className="mt-2 text-sm text-ink-soft">Moves between your own accounts are not counted as income or spending. Only what you have recorded or confirmed is included. Cash you have not written down will be missing.</p>
        </section>

        <section className="card" aria-labelledby="where">
          <h2 id="where" className="mb-4 text-2xl font-bold">Where it went</h2>
          {d.categories.length > 0 ? (
            <>
              <CategoryBars items={d.categories} total={d.itemised_minor} currency={currency} locale={locale} />
              {d.not_itemised_minor > 0 && <p className="mt-3 text-sm text-ink-soft">{m(d.not_itemised_minor)} from accounts that share totals only is not broken down.</p>}
            </>
          ) : <p className="text-ink-soft">Add a few expenses with categories and you will see where the money goes.</p>}
        </section>

        {d.days.length > 0 && (
          <section className="card lg:col-span-2" aria-labelledby="daily">
            <h2 id="daily" className="mb-3 text-2xl font-bold">Day by day</h2>
            <DailyColumns days={d.days} currency={currency} locale={locale} />
          </section>
        )}

        <section className="card" aria-labelledby="fresh">
          <h2 id="fresh" className="mb-1 text-2xl font-bold">Are my numbers current?</h2>
          <p className="mb-3 text-ink-soft">
            {d.stale_accounts === 0 ? "Every account you can see has been confirmed recently." : `${d.stale_accounts} account${d.stale_accounts > 1 ? "s have" : " has"} not been confirmed for over ${STALE_AFTER_DAYS} days.`}
          </p>
          <ul className="divide-y divide-line">
            {d.accounts.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  {a.redacted ? <p className="font-extrabold">Shared as totals only</p> : <Link href={`/accounts/${a.id}`} className="font-extrabold text-ink no-underline hover:underline">{a.name}</Link>}
                  <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-soft">
                    {KIND_LABEL[a.kind as AccountKind]}
                    {!a.redacted && <span className={a.stale ? "font-bold text-[#7a4d00]" : ""}>{a.stale && <Icon name="clock" size={14} className="mr-1 inline" />}confirmed {relativeDays(a.confirmed_days_ago)}</span>}
                  </p>
                </div>
                <Money minor={a.balance_minor} currency={a.currency} locale={locale} className="shrink-0 font-bold" />
              </li>
            ))}
          </ul>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft"><ProvenanceBadge kind="user_entered" /> Balances come from what you entered plus the transactions you recorded. No bank is connected yet.</p>
        </section>

        <section className="card" aria-labelledby="review">
          <h2 id="review" className="mb-1 text-2xl font-bold">Worth a quick look</h2>
          {d.review.uncategorised + d.review.possible_duplicates + d.review.possible_transfers === 0 ? (
            <p className="text-ink-soft">Nothing needs a second look right now.</p>
          ) : (
            <ul className="mt-2 space-y-3">
              {d.review.uncategorised > 0 && <ReviewItem href={`/transactions?p=${kind}&d=${period.start}&cat=none`} title={`${d.review.uncategorised} without a category`} why="Adding categories makes the charts more useful." />}
              {d.review.possible_duplicates > 0 && <ReviewItem href={`/transactions?p=${kind}&d=${period.start}`} title={`${d.review.possible_duplicates} possible double ${d.review.possible_duplicates > 1 ? "entries" : "entry"}`} why="Same account, amount and day. They may be two real purchases." />}
              {d.review.possible_transfers > 0 && <ReviewItem href={`/transactions?p=${kind}&d=${period.start}`} title={`${d.review.possible_transfers} possible transfer${d.review.possible_transfers > 1 ? "s" : ""} between your accounts`} why="Opposite amounts on two accounts within two days. Recording them as a transfer keeps them out of income and spending." />}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="bud">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><h2 id="bud" className="text-2xl font-bold">Budgets this month</h2><Link href="/budgets" className="font-bold">Open</Link></div>
          {bm.lines.length === 0 ? (
            <p className="text-ink-soft">No budgets yet. Give groceries, eating out and other categories a monthly limit, and we will show how you are doing. <Link href="/budgets" className="font-bold">Set budgets</Link></p>
          ) : (
            <>
              <p className="font-display text-3xl font-extrabold tnum">{bm.totals.remainingMinor >= 0 ? <>{m(bm.totals.remainingMinor)} <span className="text-lg font-bold text-ink-soft">left</span></> : <>{m(-bm.totals.remainingMinor, { className: "text-coral-deep" })} <span className="text-lg font-bold text-ink-soft">over</span></>}</p>
              <p className="mt-1 text-ink-soft">{bm.totals.over > 0 ? `${bm.totals.over} over budget` : "None over budget"}{bm.totals.near > 0 ? `, ${bm.totals.near} getting close` : ""}. {m(bm.totals.spentMinor)} spent of {m(bm.totals.budgetedMinor)}.</p>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="fore">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><h2 id="fore" className="text-2xl font-bold">Next 30 days</h2><Link href="/forecast" className="font-bold">Forecast</Link></div>
          {fc.accountCount === 0 ? <p className="text-ink-soft">Add a cash, bank or savings account to see a forecast.</p> : fc.shortfallExpected ? (
            <p className="text-coral-deep"><strong>Heads up:</strong> on the expected path your balance goes below {fc.shortfallExpected.kind === "zero" ? "zero" : "your level"} on {formatDay(fc.shortfallExpected.date, locale, { day: "numeric", month: "short" })}. <Link href="/forecast" className="font-bold">See why</Link></p>
          ) : fc.shortfallCautious ? (
            <p className="text-ink-soft"><strong className="text-ink">Worth watching.</strong> If spending runs higher than expected, your balance could go below zero on {formatDay(fc.shortfallCautious.date, locale, { day: "numeric", month: "short" })}.</p>
          ) : (
            <p className="text-ink-soft">Your balance stays above zero on both the expected and cautious paths. The lowest expected point is <strong className="text-ink">{m(fc.expected.lowest.balanceMinor)}</strong> on {formatDay(fc.expected.lowest.date, locale, { day: "numeric", month: "short" })}.</p>
          )}
          <p className="mt-2 text-sm text-ink-soft">An estimate from your bills, expected income and recent spending.</p>
        </section>

        <section className="card lg:col-span-2" aria-labelledby="soon">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <h2 id="soon" className="text-2xl font-bold">{t(lang, "home.comingUp")}</h2>
            <Link href="/bills" className="font-bold">All bills</Link>
          </div>
          {due.next.length === 0 ? (
            <p className="text-ink-soft">{due.count === 0 && ctx.role !== "child" ? <>Nothing is overdue or due in the next 14 days. <Link href="/bills/new" className="font-bold">Add a bill</Link> so it shows here.</> : "Nothing to show."}</p>
          ) : (
            <ul>{due.next.map((o) => (
              <li key={`${o.bill.id}|${o.dueDate}`}><Link href={`/bills/${o.bill.id}/pay?due=${o.dueDate}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl p-3 no-underline hover:bg-paper">
                <span><span className="block font-extrabold text-ink">{o.bill.name}</span><span className="text-sm text-ink-soft">{formatDay(o.dueDate, locale, { weekday: "short", day: "numeric", month: "short" })}{o.estimate ? " · estimate" : ""}</span></span>
                <span className="flex items-center gap-3">{m(o.amountMinor, { className: "font-bold" })}<StatusPill status={o.status} /></span>
              </Link></li>))}</ul>
          )}
        </section>

        <section className="card lg:col-span-2" aria-labelledby="goals-h">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <h2 id="goals-h" className="text-2xl font-bold">{t(lang, "home.goals")}</h2>
            <Link href="/goals" className="font-bold">{goals.length ? "All goals" : "Add a goal"}</Link>
          </div>
          {goals.length === 0 ? <p className="text-ink-soft">Saving for something? Add a goal and we will work out what to set aside each month.</p> : (
            <ul className="space-y-3">{goals.map((g) => {
              const pct = g.kind === "emergency" ? (g.coverage?.targetMinor ? Math.floor((g.saved_minor / g.coverage.targetMinor) * 100) : 0) : g.progress?.percent ?? 0;
              return (
                <li key={g.id}><Link href={`/goals/${g.id}`} className="block rounded-2xl p-2 no-underline hover:bg-paper">
                  <span className="flex flex-wrap justify-between gap-2"><span className="font-extrabold text-ink">{g.name}</span>
                    <span className="text-sm text-ink-soft">{g.kind === "emergency" ? (g.coverage?.months != null ? `${g.coverage.months} of ${g.coverage.targetMonths} months` : "Needs a spending figure") : g.progress ? PACE[g.progress.state].label : ""}</span></span>
                  <span className="my-1.5 block"><Bar percent={pct} label={`${g.name}: ${pct}%`} cls={g.progress ? PACE[g.progress.state].bar : "bg-lagoon"} /></span>
                  <span className="text-sm text-ink-soft">{m(g.saved_minor, { className: "font-bold text-ink" })} set aside</span>
                </Link></li>);
            })}</ul>
          )}
        </section>

        {alerts.some((a) => a.level === "attention") && (
          <section className="card lg:col-span-2" aria-labelledby="alerts-h">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h2 id="alerts-h" className="text-2xl font-bold">{t(lang, "home.attention")}</h2>
              <Link href="/alerts" className="font-bold">All alerts ({alerts.length})</Link>
            </div>
            <ul className="space-y-1">{alerts.filter((a) => a.level === "attention").slice(0, 3).map((a) => <li key={a.key}><Link href={a.href} className="flex items-start gap-2 rounded-2xl p-2 no-underline hover:bg-paper"><span className="text-coral-deep"><Icon name="alert" size={20} /></span><span><span className="block font-extrabold text-ink">{a.title}</span><span className="text-sm text-ink-soft">{a.detail}</span></span></Link></li>)}</ul>
          </section>
        )}

        {ideas.length > 0 && (
          <section className="card lg:col-span-2" aria-labelledby="ideas-h">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h2 id="ideas-h" className="text-2xl font-bold">{t(lang, "home.worthLook")}</h2>
              <Link href="/suggestions" className="font-bold">All ideas</Link>
            </div>
            <ul className="space-y-2">{ideas.map((i) => <li key={i.key}><Link href="/suggestions" className="block rounded-2xl p-2 no-underline hover:bg-paper"><span className="font-extrabold text-ink">{i.title}</span><span className="block text-sm text-ink-soft">{i.evidence[0]}</span></Link></li>)}</ul>
          </section>
        )}

        {debts.count > 0 && (
          <section className="card lg:col-span-2" aria-labelledby="debts-h">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h2 id="debts-h" className="text-2xl font-bold">{t(lang, "home.loans")}</h2>
              <Link href="/debts/plan" className="font-bold">Payoff plans</Link>
            </div>
            <p className="text-ink-soft">{m(debts.totalMinor, { className: "font-bold text-ink" })} still owed across {debts.count} {debts.count === 1 ? "loan or card" : "loans and cards"}, with {m(debts.monthlyMinor, { className: "font-bold text-ink" })} in regular payments each month.{debts.stale > 0 ? <> {debts.stale === 1 ? "One balance has" : `${debts.stale} balances have`} not been updated for over 45 days. <Link href="/debts" className="font-bold">Update</Link>.</> : null}</p>
          </section>
        )}

        <section className="card lg:col-span-2" aria-labelledby="recent">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="recent" className="text-2xl font-bold">{t(lang, "home.latest")}</h2>
            <Link href="/transactions" className="btn btn-quiet btn-small">See all</Link>
          </div>
          {d.recent.length === 0 ? <p className="text-ink-soft">No transactions yet. Add your first with the yellow plus button.</p> : (
            <ul className="divide-y divide-line">
              {d.recent.map((t) => (
                <li key={t.id}><Link href={`/transactions/${t.id}`} className="flex items-center justify-between gap-3 py-2.5 no-underline hover:bg-paper">
                  <span className="min-w-0"><span className="block truncate font-bold text-ink"><span aria-hidden="true">{t.category_emoji ?? (t.kind === "transfer" ? "🔁" : "❔")}</span> {t.description || "Entry"}</span>
                    <span className="block text-sm text-ink-soft">{t.account_name}</span></span>
                  <Money minor={t.amount_minor} currency={t.currency} locale={locale} tone={t.kind === "transfer" ? undefined : "auto"} signed className="shrink-0 font-extrabold" />
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="mt-6 text-sm text-ink-soft">Hearth helps you plan and track. It is not a licensed financial adviser.</p>
    </>
  );
}

function ReviewItem({ href, title, why }: { href: string; title: string; why: string }) {
  return (
    <li className="rounded-2xl bg-sun-wash p-3">
      <p className="font-extrabold">{title}</p>
      <p className="text-sm text-[#5c3a00]">{why}</p>
      <Link href={href} className="mt-1 inline-block font-extrabold text-violet">Have a look</Link>
    </li>
  );
}
