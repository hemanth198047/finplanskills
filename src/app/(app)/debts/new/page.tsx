import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireCtx, canManageHousehold } from "@/server/context";
import { listAccounts } from "@/server/accounts";
import { atLeast } from "@/domain/visibility";
import { PageHeader } from "@/ui/bits";
import { DebtForm } from "../debt-form";

export const metadata: Metadata = { title: "Add a loan or debt" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await requireCtx();
  if (!canManageHousehold(ctx.role)) redirect("/debts?notice=forbidden");
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => ({ id: a.id, name: a.name }));
  return (
    <>
      <PageHeader back={{ href: "/debts", label: "Debts" }} title="Add a loan or debt" subtitle="Type in what your latest statement says. We never log in to your lender." />
      <DebtForm accounts={accounts} currency={ctx.household.currency} defaults={{ visibility: ctx.household.sharing_style === "mostly_separate" ? "private" : "household" }} />
    </>
  );
}
