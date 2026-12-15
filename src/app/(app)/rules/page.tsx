import type { Metadata } from "next";
import { requireCtx, canManageHousehold } from "@/server/context";
import { listRules, previewRule } from "@/server/rules";
import { listCategories } from "@/server/transactions";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { Field, Notice, PageHeader, EmptyState } from "@/ui/bits";
import { createRuleAction, deleteRuleAction, applyRulesAction } from "@/app/actions/rules";
import type { MatchType, RuleDirection } from "@/domain/rules";

export const metadata: Metadata = { title: "Auto-categorise" };
export const dynamic = "force-dynamic";
const TYPES: [MatchType, string][] = [["contains", "contains"], ["starts_with", "starts with"], ["equals", "is exactly"]];
const DIRS: [RuleDirection, string][] = [["any", "money in or out"], ["out", "money out only"], ["in", "money in only"]];
const typeLabel = (t: string) => TYPES.find((x) => x[0] === t)?.[1] ?? t, dirLabel = (d: string) => DIRS.find((x) => x[0] === d)?.[1] ?? d;

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(), sp = await searchParams, can = canManageHousehold(ctx.role);
  const notice = NOTICES[first(sp.notice) ?? ""], error = first(sp.error), applied = first(sp.applied);
  const pattern = (first(sp.pattern) ?? "").slice(0, 80), type = (TYPES.some((t) => t[0] === first(sp.type)) ? first(sp.type) : "contains") as MatchType;
  const dir = (DIRS.some((d) => d[0] === first(sp.dir)) ? first(sp.dir) : "any") as RuleDirection, cat = first(sp.cat) ?? "";
  const cats = listCategories(ctx), rules = listRules(ctx);
  const pv = pattern.length >= 2 ? previewRule(ctx, { matchType: type, pattern, direction: dir }) : null;
  return (
    <>
      <PageHeader title="Auto-categorise" subtitle="Teach Hearth once, and matching entries get their category automatically. These are simple text rules you can see and change, not guesses." />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {error && <Notice tone="error">{error.slice(0, 300)}</Notice>}
      {applied !== undefined && <Notice tone="success">{Number(applied) === 1 ? "1 entry was filed." : `${Number(applied) || 0} entries were filed.`}</Notice>}
      {can ? (
        <section className="card mb-5" aria-labelledby="new"><h2 id="new" className="mb-3 text-xl font-bold">Add a rule</h2>
          <form method="get" className="grid gap-3 sm:grid-cols-2">
            <Field label="If the description" htmlFor="type"><select id="type" name="type" className="input" defaultValue={type}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="this text" htmlFor="pattern" hint="Letters and numbers only. Case and punctuation do not matter."><input id="pattern" name="pattern" className="input" defaultValue={pattern} maxLength={80} placeholder="swiggy" required /></Field>
            <Field label="Applies to" htmlFor="dir"><select id="dir" name="dir" className="input" defaultValue={dir}>{DIRS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="File it under" htmlFor="cat"><select id="cat" name="cat" className="input" defaultValue={cat} required><option value="">Choose a category…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select></Field>
            <div className="sm:col-span-2"><button className="btn btn-secondary">Check what it would catch</button></div>
          </form>
          {pv && (
            <div className="mt-4 rounded-2xl bg-paper p-4" role="status">
              <p className="font-bold">{pv.count === 0 ? "It would not catch any existing entries without a category." : `It would file ${pv.count} existing ${pv.count === 1 ? "entry" : "entries"} that have no category yet.`}</p>
              {pv.samples.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">{pv.samples.map((x) => <li key={x.id}>{x.date}: {x.description}</li>)}</ul>}
              {cat ? (
                <form action={createRuleAction} className="mt-3"><input type="hidden" name="type" value={type} /><input type="hidden" name="pattern" value={pattern} /><input type="hidden" name="dir" value={dir} /><input type="hidden" name="cat" value={cat} /><button className="btn btn-primary">Save this rule</button></form>
              ) : <p className="mt-2 text-sm text-ink-soft">Choose a category, check again, then save.</p>}
            </div>
          )}
        </section>
      ) : <Notice tone="info">Only adults in the household can add or change rules. You can still see them.</Notice>}
      <section aria-labelledby="list"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 id="list" className="text-xl font-bold">Your rules ({rules.length})</h2>
        {can && rules.length > 0 && <form action={applyRulesAction}><button className="btn btn-secondary btn-small">Apply to entries without a category</button></form>}</div>
        {rules.length === 0 ? <EmptyState title="No rules yet" icon="sparkle">Open any entry and choose "Always file entries like this one automatically", or add a rule above.</EmptyState> : (
          <ul className="space-y-2">{rules.map((r) => (
            <li key={r.id} className="card flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0"><span className="text-ink-soft">If the description {typeLabel(r.matchType)}</span> <strong>&ldquo;{r.pattern}&rdquo;</strong> <span className="text-ink-soft">({dirLabel(r.direction)}) file under</span> <strong>{r.categoryEmoji} {r.categoryName}</strong>
                <span className="block text-sm text-ink-soft">Used {r.hits} time{r.hits === 1 ? "" : "s"}. If two rules match, the one listed first wins.</span></p>
              {can && <form action={deleteRuleAction}><input type="hidden" name="id" value={r.id} /><button className="btn btn-quiet btn-small" aria-label={`Remove rule for ${r.pattern}`}>Remove</button></form>}
            </li>))}</ul>
        )}
      </section>
      <p className="mt-5 text-sm text-ink-soft">Rules only fill in entries that have no category. They never change one you chose, and they never touch transfers.</p>
    </>
  );
}
