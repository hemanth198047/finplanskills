import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/transactions";
import { listMembers } from "@/server/households";
import { first, type SP } from "@/server/period";
import { todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import { EmptyState, PageHeader } from "@/ui/bits";
import { NewTxForm } from "./form";

export const metadata: Metadata = { title: "Add a transaction" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "edit"));
  if (accounts.length === 0) return (
    <>
      <PageHeader title="Add a transaction" />
      <EmptyState title="Add an account first" icon="bank" action={<Link href="/accounts/new" className="btn btn-primary">Add an account</Link>}>Each transaction belongs to an account, such as your wallet for cash spending.</EmptyState>
    </>
  );
  const pre = first(sp.account);
  return (
    <>
      <PageHeader title="Add a transaction" subtitle="Quick to fill in. Cash and anything your accounts do not show belongs here." />
      <NewTxForm
        accounts={accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))}
        categories={listCategories(ctx)}
        members={listMembers(ctx).map((m) => ({ id: m.id, name: m.display_name }))}
        today={todayIn(ctx.household.time_zone)} me={ctx.memberId}
        defaultAccount={accounts.find((a) => a.id === pre)?.id ?? accounts[0].id}
        defaultScope={ctx.household.sharing_style === "shared" ? "shared" : "personal"}
      />
    </>
  );
}
