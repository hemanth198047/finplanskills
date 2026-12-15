import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getDebt, balanceHistory } from "@/server/debts";
import { DEBT_KINDS } from "@/server/debt-labels";
import { NotFoundError } from "@/server/accounts";
import { simulate } from "@/domain/debt";
import { todayIn } from "@/domain/dates";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { Money, Notice, PageHeader } from "@/ui/bits";
import { formatDay } from "@/ui/format";
import { lengthLabel, monthName } from "@/ui/debt-bits";
import { archiveDebtAction, deleteDebtAction } from "@/app/actions/debts";
import { Comments } from "@/ui/comments";
import { BalanceForm } from "./balance-form";

export const metadata: Metadata = { title: "Loan or debt" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const { id } = await params; const sp = await searchParams;
  let d; try { d = getDebt(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  const { locale, currency } = ctx.household, today = todayIn(ctx.household.time_zone);
  const notice = NOTICES[first(sp.notice) ?? ""];
  const hist = balanceHistory(ctx, id);
  const M = (n: number, c = "") => <Money minor={n} currency={currency} locale={locale} className={c} />;
  const day = (x: string) => formatDay(x, locale, { day: "numeric", month: "short", year: "numeric" });
  const plan = simulate([{ id: d.id, name: d.name, balanceMinor: d.balance_minor, rateBp: d.rate_bp, paymentMinor: d.payment_minor }], 0, "minimum");
  const monthlyInterest = Math.round((d.balance_minor * d.rate_bp) / 120000);

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader back={{ href: d.archived ? "/debts?archived=1" : "/debts", label: "Debts" }} title={d.name}
        subtitle={`${DEBT_KINDS[d.kind]}${d.lender ? `, ${d.lender}` : ""}. ${d.visibility === "private" ? "Only you can see this." : `Added by ${d.creator_name}.`}${d.account_name ? ` Linked to ${d.account_name}.` : ""}`}
        action={d.canEdit && !d.archived ? <Link href={`/debts/${id}/edit`} className="btn btn-secondary">Edit</Link> : undefined} />
      <section className="card" aria-labelledby="now">
        <h2 id="now" className="sr-only">Where it stands</h2>
        <p className="font-display text-4xl font-bold text-ink">{M(d.balance_minor)}</p>
        <p className="text-sm text-ink-soft">Still owed as of {day(d.balance_as_of)}. Entered by you, so check it against your latest statement.</p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <div><dt className="text-sm text-ink-soft">Interest rate</dt><dd className="font-bold">{d.rate_bp / 100}% a year</dd></div>
          <div><dt className="text-sm text-ink-soft">Monthly payment</dt><dd className="font-bold">{M(d.payment_minor)}</dd></div>
          <div><dt className="text-sm text-ink-soft">Interest added each month (about)</dt><dd className="font-bold">{M(monthlyInterest)}</dd></div>
        </dl>
        <p className="mt-4 text-ink-soft">
          {d.balance_minor === 0 ? "Nothing owed. Well done." : plan.months === null
            ? <>The monthly payment is not enough to cover the interest, so the balance will not go down on its own. Extra payments or a lower rate would change that. <Link href="/debts/plan" className="font-bold">Try extra payments</Link>.</>
            : <>Paying {M(d.payment_minor)} every month, this would be cleared in about <strong className="text-ink">{lengthLabel(plan.months)}</strong> (around {monthName(today, plan.months, locale)}), with about {M(plan.interestMinor, "font-bold text-ink")} of interest. This is an estimate that assumes a fixed rate and on-time payments.</>}
        </p>
      </section>
      {d.canEdit && !d.archived && <section className="card mt-5" aria-labelledby="upd"><h2 id="upd" className="mb-3 text-xl font-bold">Update what is owed</h2><BalanceForm id={id} currency={currency} /></section>}
      <section className="card mt-5" aria-labelledby="hist">
        <h2 id="hist" className="mb-3 text-xl font-bold">Balance history</h2>
        <ul className="divide-y divide-line">{hist.map((h) => <li key={h.id} className="flex justify-between gap-2 py-2"><span className="text-ink-soft">{day(h.date)}{h.member_name ? ` by ${h.member_name}` : ""}</span>{M(h.balance_minor, "font-bold")}</li>)}</ul>
      </section>
      <Comments ctx={ctx} type="debt" id={id} />

      {d.canEdit && (
        <section className="mt-5 flex flex-wrap gap-3">
          <form action={archiveDebtAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="archive" value={d.archived ? "0" : "1"} /><button className="btn btn-secondary">{d.archived ? "Restore" : "Archive (for example once repaid)"}</button></form>
          <details className="rounded-2xl border border-line px-3 py-1"><summary className="cursor-pointer font-bold text-coral-deep">Delete</summary>
            <form action={deleteDebtAction} className="py-2"><input type="hidden" name="id" value={id} /><p className="mb-2 text-ink-soft">This removes it and its history. It cannot be undone.</p><button className="btn btn-danger">Yes, delete it</button></form></details>
        </section>
      )}
    </>
  );
}
