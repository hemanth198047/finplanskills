import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireCtx, canManageHousehold } from "@/server/context";
import { listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/transactions";
import { todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { PageHeader } from "@/ui/bits";
import { BillForm } from "../bill-form";

export const metadata: Metadata = { title: "Add a bill" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await requireCtx();
  if (!canManageHousehold(ctx.role)) redirect("/bills?notice=forbidden");
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted).map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  return (
    <>
      <PageHeader back={{ href: "/bills", label: "Bills" }} title="Add a bill" subtitle="Tell us once. We work out every due date from here." />
      <BillForm accounts={accounts} categories={listCategories(ctx)} defaults={{ visibility: ctx.household.sharing_style === "mostly_separate" ? "private" : "household" }} today={todayIn(ctx.household.time_zone)} currency={ctx.household.currency} />
    </>
  );
}
