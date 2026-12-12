import type { Metadata } from "next";
import { requireCtx } from "@/server/context";
import { defaultVisibility } from "@/server/households";
import { first, type SP } from "@/server/period";
import { PageHeader } from "@/ui/bits";
import { NewAccountForm } from "./form";

export const metadata: Metadata = { title: "Add an account" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const firstRun = first(sp.first) === "1";
  return (
    <>
      <PageHeader back={firstRun ? undefined : { href: "/accounts", label: "Accounts" }}
        title={firstRun ? "Add your first account" : "Add an account"}
        subtitle="You enter the balance yourself. Nothing here connects to a bank, and we never ask for banking passwords." />
      <NewAccountForm currency={ctx.household.currency} defaultVisibility={defaultVisibility(ctx.household.sharing_style)} />
    </>
  );
}
