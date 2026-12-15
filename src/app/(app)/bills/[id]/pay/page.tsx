import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getBill, occurrences } from "@/server/bills";
import { listAccounts, NotFoundError } from "@/server/accounts";
import { listTransactions } from "@/server/transactions";
import { isValidISODate, todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { minorToMajor, currencyExponent } from "@/domain/money";
import { first, type SP } from "@/server/period";
import { Money, Notice, PageHeader } from "@/ui/bits";
import { StatusPill } from "@/ui/bill-bits";
import { formatDay } from "@/ui/format";
import { PayForm } from "./form";

export const metadata: Metadata = { title: "Settle a payment" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const due = first((await searchParams).due) ?? "";
  let b; try { b = getBill(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  if (!b.canEdit) redirect(`/bills/${id}?notice=forbidden`);
  if (!isValidISODate(due)) notFound();
  const today = todayIn(ctx.household.time_zone);
  const occ = occurrences(ctx, due, due, today, { withMatches: true }).find((o) => o.bill.id === id);
  if (!occ) notFound();
  if (occ.settled) redirect(`/bills/${id}`);
  const { locale } = ctx.household;
  const txById = new Map(listTransactions(ctx, { limit: 5000 }).map((t) => [t.id, t]));
  const matches = occ.matches.map((m) => ({ ...m, tx: txById.get(m.txnId)! })).filter((m) => m.tx).map((m) => ({
    id: m.txnId, reasons: m.reasons, description: m.tx.description, account: m.tx.account_name, date: formatDay(m.tx.date, locale, { day: "numeric", month: "short" }), amountMinor: Math.abs(m.tx.amount_minor), currency: m.tx.currency,
  }));
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "edit") && !a.redacted).map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const amount = minorToMajor(occ.amountMinor, b.currency).toFixed(currencyExponent(b.currency));
  return (
    <>
      <PageHeader back={{ href: "/bills", label: "Bills" }} title={b.name}
        subtitle={<span className="flex flex-wrap items-center gap-2">Due {formatDay(due, locale, { weekday: "long", day: "numeric", month: "long" })} · <Money minor={occ.amountMinor} currency={b.currency} locale={locale} /> {occ.estimate ? "(estimate)" : ""}<StatusPill status={occ.status} income={b.direction === "in"} /></span>} />
      {matches.length === 0 && <div className="mb-4"><Notice tone="info">We did not find a payment in your accounts that looks like this one. You can record the payment now, or mark it paid if you settled it some other way.</Notice></div>}
      <PayForm income={b.direction === "in"} locale={locale} id={id} due={due} matches={matches} accounts={accounts} defaultAccount={b.account_id && accounts.some((a) => a.id === b.account_id) ? b.account_id : accounts[0]?.id ?? ""} defaultDate={due > today ? today : due} defaultAmount={amount} />
      <p className="mt-4"><Link href={`/bills/${id}`} className="font-bold">See the full history</Link></p>
    </>
  );
}
