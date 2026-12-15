import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { listBills, occurrences, LOOKBACK_DAYS } from "@/server/bills";
import { kindText } from "@/server/bill-labels";
import { addDays, daysBetween, todayIn } from "@/domain/dates";
import { FREQUENCY_LABEL } from "@/domain/recurrence";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { EmptyState, Money, Notice, PageHeader } from "@/ui/bits";
import { StatusPill } from "@/ui/bill-bits";
import { formatDay } from "@/ui/format";
import { Icon } from "@/ui/icons";

export const metadata: Metadata = { title: "Bills" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const notice = NOTICES[first(sp.notice) ?? ""];
  const { locale } = ctx.household;
  const today = todayIn(ctx.household.time_zone);
  const all = occurrences(ctx, addDays(today, -LOOKBACK_DAYS), addDays(today, 60), today, { withMatches: true });
  const open = all.filter((o) => !o.settled);
  const overdue = open.filter((o) => o.status === "overdue");
  const week = open.filter((o) => o.status !== "overdue" && daysBetween(today, o.dueDate) <= 7);
  const later = open.filter((o) => o.status !== "overdue" && daysBetween(today, o.dueDate) > 7);
  const recent = all.filter((o) => o.settled).reverse().slice(0, 5);
  const bills = listBills(ctx);
  const canAdd = ctx.role === "owner" || ctx.role === "adult";

  const Row = (o: (typeof all)[number]) => (
    <li key={`${o.bill.id}|${o.dueDate}`}>
      <Link href={o.settled ? `/bills/${o.bill.id}` : `/bills/${o.bill.id}/pay?due=${o.dueDate}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl p-3 no-underline hover:bg-paper">
        <span className="min-w-0">
          <span className="block truncate font-extrabold text-ink">{o.bill.name}</span>
          <span className="block text-sm text-ink-soft">{formatDay(o.dueDate, locale, { weekday: "short", day: "numeric", month: "short" })} · {kindText(o.bill)}{o.bill.visibility === "private" ? " · only you" : ""}</span>
          {o.matches.length > 0 && <span className="mt-0.5 inline-flex items-center gap-1 text-sm font-bold text-lagoon-deep"><Icon name="link" size={14} />A payment may match. Check it.</span>}
        </span>
        <span className="flex items-center gap-3">
          <span className="text-right"><Money minor={o.amountMinor} currency={o.bill.currency} locale={locale} className="font-display text-lg font-bold" />{o.estimate && !o.settled && <span className="block text-xs font-bold text-[#7a4d00]">estimate</span>}</span>
          <StatusPill status={o.status} income={o.bill.direction === "in"} />
        </span>
      </Link>
    </li>
  );
  const Section = (id: string, title: string, rows: typeof all, tone = "") => rows.length > 0 && (
    <section className={`card mb-5 ${tone}`} aria-labelledby={id}><h2 id={id} className="mb-1 text-2xl font-bold">{title}</h2><ul>{rows.map(Row)}</ul></section>
  );

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader title="Bills" subtitle="Rent, EMIs, subscriptions, salary and anything else that repeats. Reminders show here and on Home."
        action={<span className="flex flex-wrap gap-2"><Link href="/bills/calendar" className="btn btn-secondary">Calendar</Link>{canAdd && <Link href="/bills/new" className="btn btn-primary"><Icon name="plus" size={20} />Add a bill</Link>}</span>} />

      {bills.length === 0 ? (
        <EmptyState title="No bills yet" icon="calendar" action={canAdd ? <Link href="/bills/new" className="btn btn-primary">Add your first bill</Link> : undefined}>
          Add rent, an EMI, electricity or a subscription once. We work out when each is due, remind you in the app, and help you match the payment when it appears in your accounts.
        </EmptyState>
      ) : (
        <>
          {open.length === 0 && <Notice tone="success">Nothing is due in the next two months, and nothing is overdue.</Notice>}
          {Section("over", "Overdue", overdue, "border-coral")}
          {Section("week", "In the next 7 days", week)}
          {Section("later", "Later", later)}
          {Section("done", "Recently settled", recent)}

          <section className="card" aria-labelledby="all">
            <h2 id="all" className="mb-1 text-2xl font-bold">All your bills</h2>
            <ul className="divide-y divide-line">{bills.map((b) => (
              <li key={b.id}><Link href={`/bills/${b.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 no-underline">
                <span><span className="font-extrabold text-ink">{b.name}</span><span className="block text-sm text-ink-soft">{b.direction === "in" ? "Money in · " : ""}{FREQUENCY_LABEL[b.frequency]}{b.active ? "" : " · paused"}</span></span>
                <Money minor={b.amount_minor} currency={b.currency} locale={locale} className="font-bold" />
              </Link></li>))}</ul>
            <p className="mt-3 text-sm text-ink-soft">Reminders appear inside the app. Email and phone notifications are not set up. To get alerts on your phone, add the <a className="font-bold" href="/bills/calendar.ics">calendar file</a> to your calendar app.</p>
          </section>
        </>
      )}
    </>
  );
}
