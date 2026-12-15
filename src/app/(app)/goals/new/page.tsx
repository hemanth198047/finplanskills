import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireCtx, canManageHousehold } from "@/server/context";
import { listAccounts } from "@/server/accounts";
import { listGoals } from "@/server/goals";
import { todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { first, type SP } from "@/server/period";
import { PageHeader } from "@/ui/bits";
import { GoalForm } from "../goal-form";

export const metadata: Metadata = { title: "Add a goal" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  if (!canManageHousehold(ctx.role)) redirect("/goals?notice=forbidden");
  const kind = first((await searchParams).kind);
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const have = listGoals(ctx).some((g) => g.kind === "emergency" && g.created_by === ctx.memberId);
  return (
    <>
      <PageHeader back={{ href: "/goals", label: "Goals" }} title="Add a goal" subtitle="Say what you are saving for. You can change anything later." />
      <GoalForm accounts={accounts} defaults={{ kind: kind === "emergency" && !have ? "emergency" : kind === "sinking_fund" ? "sinking_fund" : "goal", visibility: ctx.household.sharing_style === "mostly_separate" ? "private" : "household" }} currency={ctx.household.currency} today={todayIn(ctx.household.time_zone)} haveEmergency={have} />
    </>
  );
}
