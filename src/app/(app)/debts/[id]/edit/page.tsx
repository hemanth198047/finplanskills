import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getDebt } from "@/server/debts";
import { listAccounts, NotFoundError } from "@/server/accounts";
import { atLeast } from "@/domain/visibility";
import { currencyExponent, minorToMajor } from "@/domain/money";
import { PageHeader } from "@/ui/bits";
import { DebtForm } from "../../debt-form";

export const metadata: Metadata = { title: "Edit" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  let d; try { d = getDebt(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  if (!d.canEdit) redirect(`/debts/${id}?notice=forbidden`);
  const cur = ctx.household.currency, f = (n: number) => minorToMajor(n, cur).toFixed(currencyExponent(cur));
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => ({ id: a.id, name: a.name }));
  return (
    <>
      <PageHeader back={{ href: `/debts/${id}`, label: d.name }} title="Edit" />
      <DebtForm id={id} accounts={accounts} currency={cur}
        defaults={{ name: d.name, kind: d.kind, lender: d.lender ?? "", balance: f(d.balance_minor), rate: (d.rate_bp / 100).toString(), payment: f(d.payment_minor), dueDay: d.due_day ? String(d.due_day) : "", account: d.account_id ?? "", visibility: d.visibility, notes: d.notes ?? "" }} />
    </>
  );
}
