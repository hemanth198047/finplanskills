import { unlinkAction } from "@/app/actions/transfers";
import type { Metadata } from "next";
import Link from "next/link";
import { suggestPattern } from "@/domain/rules";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { listCategories, listTransactions } from "@/server/transactions";
import { listMembers } from "@/server/households";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { Notice, PageHeader, ProvenanceBadge } from "@/ui/bits";
import { Comments } from "@/ui/comments";
import { EditTxForm } from "./form";
import { deleteTxAction } from "@/app/actions/transactions";

export const metadata: Metadata = { title: "Transaction" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const sp = await searchParams;
  const tx = listTransactions(ctx, { limit: 5000 }).find((t) => t.id === id);
  if (!tx) notFound();
  const notice = NOTICES[first(sp.notice) ?? ""];
  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader back={{ href: "/transactions", label: "Activity" }} title={tx.kind === "transfer" ? "Transfer between your accounts" : "Transaction"}
        subtitle={<span className="flex flex-wrap items-center gap-2">{tx.account_name} <ProvenanceBadge kind={tx.source === "imported" ? "imported" : tx.source === "inferred" ? "inferred" : "user_entered"} />
          {tx.verification === "unconfirmed" && <span className="badge badge-estimate">Not confirmed yet</span>}</span>} />
      {tx.kind === "transfer" && <Notice tone="info">Moving money between your own accounts is not income or spending, so it is left out of those totals. Deleting this removes both sides.</Notice>}
      {tx.description_original && tx.description_original !== tx.description && <p className="mb-3 text-sm text-ink-soft">Original text from the source: <q>{tx.description_original}</q></p>}
      {tx.editable ? (
        <>
          <EditTxForm tx={{ id: tx.id, kind: tx.kind, amountMinor: Math.abs(tx.amount_minor), currency: tx.currency, date: tx.date, description: tx.description, category: tx.category_id ?? "", scope: tx.scope, notes: tx.notes ?? "", payer: tx.payer_member_id ?? "", isTransfer: Boolean(tx.transfer_group_id) }}
            categories={listCategories(ctx)} members={listMembers(ctx).map((m) => ({ id: m.id, name: m.display_name }))} />
          {tx.kind !== "transfer" && suggestPattern(tx.description) && <p className="mt-4 text-sm"><Link href={`/rules?pattern=${encodeURIComponent(suggestPattern(tx.description)!)}&dir=${tx.amount_minor < 0 ? "out" : "in"}${tx.category_id ? `&cat=${tx.category_id}` : ""}`} className="font-bold text-violet underline">Always file entries like this one automatically</Link></p>}
          {tx.transfer_group_id && tx.editable && <form action={unlinkAction} className="mt-6"><input type="hidden" name="id" value={tx.id} /><button className="btn btn-secondary">Unlink this transfer</button><p className="mt-1 text-sm text-ink-soft">Turns both sides back into ordinary money in and money out. No balance changes.</p></form>}
          <form action={deleteTxAction} className="mt-6"><input type="hidden" name="id" value={tx.id} /><button className="btn btn-danger">Delete this entry</button></form>
        </>
      ) : <Notice tone="info">You can view this entry but not change it. Only people with edit access to the account can.</Notice>}
      <Comments ctx={ctx} type="transaction" id={tx.id} />
    </>
  );
}
