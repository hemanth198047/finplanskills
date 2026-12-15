import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { suggestTransferLinks } from "@/server/transfer-links";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { Notice, EmptyState, PageHeader, Money } from "@/ui/bits";
import { linkAction, hideAction } from "@/app/actions/transfers";

export const metadata: Metadata = { title: "Link transfers" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(), sp = await searchParams;
  const notice = NOTICES[first(sp.notice) ?? ""], error = first(sp.error);
  const { pairs, ambiguous, dismissed } = suggestTransferLinks(ctx);
  return (
    <>
      <PageHeader back={{ href: "/transactions", label: "Activity" }} title="Link transfers" subtitle="Money moved between your own accounts should not count as income or spending. These pairs look like one move." />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {error && <Notice tone="error">{error.slice(0, 300)}</Notice>}
      {pairs.length === 0 ? (
        <EmptyState title="No pairs to link" icon="sparkle">When the same amount leaves one account and arrives in another within three days, it shows up here for you to confirm. Only accounts you can edit are checked.</EmptyState>
      ) : (
        <ul className="space-y-4">
          {pairs.map((p) => (
            <li key={p.key} className="card">
              <h2 className="text-xl font-extrabold"><Money minor={p.amountMinor} currency={p.out.currency} locale={ctx.household.locale} /> from {p.outAccount} to {p.intoAccount}</h2>
              <dl className="mt-2 grid gap-1 text-ink-soft sm:grid-cols-2">
                <div><dt className="font-bold text-ink">Left {p.outAccount}</dt><dd>{p.out.date}{p.out.description ? `: ${p.out.description}` : ""}</dd></div>
                <div><dt className="font-bold text-ink">Arrived in {p.intoAccount}</dt><dd>{p.into.date}{p.into.description ? `: ${p.into.description}` : ""}</dd></div>
              </dl>
              <p className="mt-2 text-sm text-ink-soft">{p.daysApart === 0 ? "Same day." : `${p.daysApart} day${p.daysApart === 1 ? "" : "s"} apart.`} Linking changes how both entries are counted, not any balance. You can unlink it later.</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <form action={linkAction}><input type="hidden" name="out" value={p.out.id} /><input type="hidden" name="into" value={p.into.id} /><button className="btn btn-primary btn-small">Yes, this is one transfer</button></form>
                <form action={hideAction}><input type="hidden" name="out" value={p.out.id} /><input type="hidden" name="into" value={p.into.id} /><button className="btn btn-quiet btn-small">No, they are separate</button></form>
              </div>
            </li>
          ))}
        </ul>
      )}
      {ambiguous > 0 && <p className="mt-5 rounded-2xl bg-sun-wash px-4 py-3 text-sm font-bold">{ambiguous} entr{ambiguous === 1 ? "y" : "ies"} could match more than one other entry, so we did not guess. Record those as a transfer by hand if they are one.</p>}
      {dismissed > 0 && <p className="mt-3 text-sm text-ink-soft">{dismissed} pair{dismissed === 1 ? "" : "s"} you marked as separate {dismissed === 1 ? "is" : "are"} hidden.</p>}
      <p className="mt-5 text-sm text-ink-soft">Looking back {120} days. Prefer to enter one by hand? <Link href="/transactions/new?kind=transfer" className="font-bold text-violet underline">Add a transfer</Link>.</p>
    </>
  );
}
