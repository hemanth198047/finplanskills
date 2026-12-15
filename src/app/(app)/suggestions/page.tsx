import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { suggestionsFor, dismissedCount, RULES } from "@/server/suggestions";
import { EmptyState, PageHeader } from "@/ui/bits";
import { dismissAction, restoreAction } from "@/app/actions/collab";

export const metadata: Metadata = { title: "Ideas" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await requireCtx();
  const list = suggestionsFor(ctx), dismissed = dismissedCount(ctx);
  return (
    <>
      <PageHeader title="Ideas for you" subtitle="Gentle things worth a look, each with the facts behind it. You can dismiss any of them." />
      {list.length === 0 ? (
        <EmptyState title="Nothing to flag right now" icon="sparkle">Ideas appear when something in the numbers you can see is worth a look. Nothing is wrong if this list is empty.</EmptyState>
      ) : (
        <ul className="space-y-4">
          {list.map((s) => (
            <li key={s.key} className="card">
              <h2 className="text-xl font-extrabold text-ink">{s.title}</h2>
              <p className="mt-1 text-ink-soft">{s.body}</p>
              <details className="mt-3 rounded-2xl bg-paper px-3 py-2"><summary className="cursor-pointer font-bold">Why am I seeing this?</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-soft">{s.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul></details>
              <div className="mt-3 flex flex-wrap gap-3">
                {s.action && <Link href={s.action.href} className="btn btn-secondary btn-small">{s.action.label}</Link>}
                <form action={dismissAction}><input type="hidden" name="key" value={s.key} /><button className="btn btn-quiet btn-small" aria-label={`Dismiss: ${s.title}`}>Dismiss</button></form>
              </div>
            </li>
          ))}
        </ul>
      )}
      {dismissed > 0 && <form action={restoreAction} className="mt-5"><button className="btn btn-quiet">Bring back the {dismissed} idea{dismissed === 1 ? "" : "s"} I dismissed</button></form>}
      <section className="card mt-6" aria-labelledby="how"><h2 id="how" className="mb-2 text-xl font-bold">How ideas are chosen</h2>
        <p className="text-ink-soft">Ideas come from fixed rules applied to figures you can see, not from AI guesses and not from other people's data. For example: a category up by {RULES.spendJumpPercent}% or more month on month, a budget gone over, five or more transactions without a category, a debt payment smaller than its monthly interest, or a goal running behind. They are prompts to look, not advice about what you should do.</p></section>
    </>
  );
}
