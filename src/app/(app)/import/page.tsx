import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { listAccounts } from "@/server/accounts";
import { first, type SP } from "@/server/period";
import { atLeast } from "@/domain/visibility";
import { EmptyState, PageHeader } from "@/ui/bits";
import { UploadForm } from "./form";

export const metadata: Metadata = { title: "Import a statement" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "edit"));
  if (!accounts.length) return (<><PageHeader title="Import a statement" /><EmptyState title="Add an account first" icon="bank" action={<Link href="/accounts/new" className="btn btn-primary">Add an account</Link>}>A statement is imported into one of your accounts.</EmptyState></>);
  return (
    <>
      <PageHeader back={{ href: "/accounts", label: "Accounts" }} title="Import a statement"
        subtitle="Upload a file you downloaded from your bank. You check everything before anything is saved." />
      <UploadForm accounts={accounts.map((a) => ({ id: a.id, name: a.name, kind: a.kind }))} preselect={first(sp.account) ?? ""} />
    </>
  );
}
