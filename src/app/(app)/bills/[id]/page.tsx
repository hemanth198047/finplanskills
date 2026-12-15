import { Comments } from "@/ui/comments";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getBill, history, occurrences } from "@/server/bills";
import { kindText } from "@/server/bill-labels";
import { NotFoundError } from "@/server/accounts";
import { addDays, todayIn } from "@/domain/dates";
import { FREQUENCY_LABEL } from "@/domain/recurrence";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { Money, Notice, PageHeader } from "@/ui/bits";
import { StatusPill } from "@/ui/bill-bits";
import { formatDay } from "@/ui/format";
import { pauseAction, deleteBillAction, reopenAction } from "@/app/actions/bills";

export const metadata: Metadata = { title: "Bill" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const sp = await searchParams;
  let b; try { b = getBill(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  const n = NOTICES[first(sp.notice) ?? ""];
  const { locale } = ctx.household;
  const today = todayIn(ctx.household.time_zone);
  const upcoming = occurrences(ctx, today, addDays(today, 400), today).filter((o) => o.bill.id === id && !o.settled).slice(0, 4);
  const past = history(ctx, id);
  const day = (d: string) => formatDay(d, locale, { day: "numeric", month: "short", year: "numeric" });
  return (
    <>
      {n && <Notice tone={n.tone}>{n.text}</Notice>}
      <PageHeader back={{ href: "/bills", label: "Bills" }} title={b.name}
        subtitle={<>{kindText(b)} · {FREQUENCY_LABEL[b.frequency]}{!b.active ? " · paused" : ""}{b.visibility === "private" ? " · only you can see this" : ""}</>}
        action={b.canEdit ? <Link href={`/bills/${id}/edit`} className="btn btn-secondary">Edit</Link> : undefined} />

      <section className="card mb-5" aria-labelledby="det">
        <h2 id="det" className="mb-2 text-2xl font-bold">Details</h2>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <div><dt className="text-sm text-ink-soft">Amount</dt><dd className="font-bold"><Money minor={b.amount_minor} currency={b.currency} locale={locale} />{b.amount_is_estimate ? " (estimate, changes each time)" : ""}</dd></div>
          <div><dt className="text-sm text-ink-soft">First due</dt><dd className="font-bold">{day(b.start_date)}</dd></div>
          <div><dt className="text-sm text-ink-soft">Last due</dt><dd className="font-bold">{b.end_date ? day(b.end_date) : "No end date"}</dd></div>
          <div><dt className="text-sm text-ink-soft">Reminder</dt><dd className="font-bold">{b.remind_days === 0 ? "On the day" : `${b.remind_days} days before`}</dd></div>
          <div><dt className="text-sm text-ink-soft">Usually paid from</dt><dd className="font-bold">{b.account_name ?? "Not set"}</dd></div>
          <div><dt className="text-sm text-ink-soft">Added by</dt><dd className="font-bold">{b.creator_name}</dd></div>
        </dl>
        {b.notes && <p className="mt-3 whitespace-pre-line text-ink-soft">{b.notes}</p>}
      </section>

      <section className="card mb-5" aria-labelledby="next">
        <h2 id="next" className="mb-1 text-2xl font-bold">Coming up</h2>
        {!b.active ? <p className="text-ink-soft">Paused, so nothing is scheduled.</p> : upcoming.length === 0 ? <p className="text-ink-soft">No more due dates.</p> : (
          <ul>{upcoming.map((o) => (
            <li key={o.dueDate}><Link href={`/bills/${id}/pay?due=${o.dueDate}`} className="flex items-center justify-between gap-3 rounded-2xl p-3 no-underline hover:bg-paper">
              <span className="font-bold text-ink">{day(o.dueDate)}</span><span className="flex items-center gap-3"><Money minor={o.amountMinor} currency={b.currency} locale={locale} /><StatusPill status={o.status} income={b.direction === "in"} /></span>
            </Link></li>))}</ul>
        )}
      </section>

      <section className="card mb-5" aria-labelledby="hist">
        <h2 id="hist" className="mb-1 text-2xl font-bold">History</h2>
        {past.length === 0 ? <p className="text-ink-soft">Nothing has been marked paid or skipped yet.</p> : (
          <ul className="divide-y divide-line">{past.map((h) => (
            <li key={h.due_date} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><span className="font-bold">{day(h.due_date)}</span> <span className="text-sm text-ink-soft">{h.status === "skipped" ? "skipped" : `paid ${h.paid_on ? day(h.paid_on) : ""}${h.transaction_id ? "" : ", no transaction linked"}`}</span></span>
              <span className="flex items-center gap-3">{h.status === "paid" && h.amount_minor ? <Money minor={h.amount_minor} currency={b.currency} locale={locale} /> : null}
                {b.canEdit && <form action={reopenAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="due" value={h.due_date} /><button className="btn btn-quiet btn-small">Undo</button></form>}</span>
            </li>))}</ul>
        )}
      </section>

      {b.canEdit && (
        <section className="card" aria-labelledby="manage">
          <h2 id="manage" className="mb-2 text-2xl font-bold">Manage</h2>
          <div className="flex flex-wrap gap-3">
            <form action={pauseAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="active" value={b.active ? "0" : "1"} /><button className="btn btn-secondary">{b.active ? "Pause this bill" : "Resume this bill"}</button></form>
            <form action={deleteBillAction}><input type="hidden" name="id" value={id} /><button className="btn btn-danger">Delete this bill</button></form>
          </div>
          <p className="mt-3 text-sm text-ink-soft">Deleting removes the schedule and history. Payments you recorded stay in your activity.</p>
        </section>
      )}
      <Comments ctx={ctx} type="bill" id={id} />
    </>
  );
}
