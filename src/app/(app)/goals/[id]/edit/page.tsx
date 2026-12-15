import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getGoal } from "@/server/goals";
import { listAccounts, NotFoundError } from "@/server/accounts";
import { todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { currencyExponent, minorToMajor } from "@/domain/money";
import { PageHeader } from "@/ui/bits";
import { GoalForm } from "../../goal-form";

export const metadata: Metadata = { title: "Edit goal" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  let g; try { g = getGoal(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  if (!g.canEdit) redirect(`/goals/${id}?notice=forbidden`);
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const f = (n: number | null) => (n == null ? "" : minorToMajor(n, g.currency).toFixed(currencyExponent(g.currency)));
  return (
    <>
      <PageHeader back={{ href: `/goals/${id}`, label: g.name }} title="Edit goal" subtitle="The money already set aside stays as it is." />
      <GoalForm id={id} accounts={accounts} currency={g.currency} today={todayIn(ctx.household.time_zone)} haveEmergency
        defaults={{ kind: g.kind, name: g.name, target: f(g.target_minor), targetDate: g.target_date ?? "", repeat: g.repeat, months: String(g.target_months ?? 6), essentials: f(g.essentials_override_minor), account: g.account_id ?? "", visibility: g.visibility, notes: g.notes ?? "" }} />
    </>
  );
}
