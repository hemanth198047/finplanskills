import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getBill } from "@/server/bills";
import { listAccounts, NotFoundError } from "@/server/accounts";
import { listCategories } from "@/server/transactions";
import { todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { minorToMajor, currencyExponent } from "@/domain/money";
import { PageHeader } from "@/ui/bits";
import { BillForm } from "../../bill-form";

export const metadata: Metadata = { title: "Edit bill" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  let b; try { b = getBill(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  if (!b.canEdit) redirect(`/bills/${id}?notice=forbidden`);
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const defaults = {
    direction: b.direction, name: b.name, kind: b.kind, amount: minorToMajor(b.amount_minor, b.currency).toFixed(currencyExponent(b.currency)), estimate: b.amount_is_estimate ? "1" : "",
    account: b.account_id ?? "", category: b.category_id ?? "", frequency: b.frequency, startDate: b.start_date, endDate: b.end_date ?? "",
    remindDays: String(b.remind_days), visibility: b.visibility, notes: b.notes ?? "",
  };
  return (
    <>
      <PageHeader back={{ href: `/bills/${id}`, label: b.name }} title="Edit bill" subtitle="Changes apply to dates that are not settled yet. Payments you already marked stay as they are." />
      <BillForm id={id} accounts={accounts} categories={listCategories(ctx)} defaults={defaults} today={todayIn(ctx.household.time_zone)} currency={b.currency} />
    </>
  );
}
