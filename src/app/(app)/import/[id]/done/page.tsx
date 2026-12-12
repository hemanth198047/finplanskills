import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getBatchRow } from "@/server/imports";
import { getAccount, NotFoundError } from "@/server/accounts";
import { PageHeader, Notice } from "@/ui/bits";
import { undoImportAction } from "@/app/actions/imports";

export const metadata: Metadata = { title: "Import saved" };
export const dynamic = "force-dynamic";

export default async function Done({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  let b, a;
  try { b = getBatchRow(ctx, id); a = getAccount(ctx, b.account_id, "edit"); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  if (b.status === "undone") return <Notice tone="info">This import was undone.</Notice>;
  return (
    <>
      <PageHeader title="Statement saved" subtitle={<>{b.imported_count} transaction{b.imported_count === 1 ? "" : "s"} added to {a.name}. They are marked as imported from a file.</>} />
      <div className="card space-y-4">
        <p className="text-ink-soft">The uploaded file was not kept. Only the transactions you chose were saved. Anything you ticked that already existed was skipped, so uploading overlapping statements is safe.</p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/transactions?acct=${a.id}`} className="btn btn-primary">See the transactions</Link>
          <Link href={`/import?account=${a.id}`} className="btn btn-secondary">Import another statement</Link>
          <Link href={`/accounts/${a.id}`} className="btn btn-quiet">Back to account</Link>
        </div>
        <form action={undoImportAction}><input type="hidden" name="id" value={b.id} /><button className="btn btn-danger btn-small">Undo this import</button></form>
      </div>
    </>
  );
}
