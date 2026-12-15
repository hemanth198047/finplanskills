"use client";
import { useActionState } from "react";
import Link from "next/link";
import { askAction, type AskState } from "@/app/actions/ai";
import { ReportView } from "@/ui/report-view";
import { Notice } from "@/ui/bits";

const EXAMPLES = ["How much did we spend on food last month?", "What did I earn this year?", "Which bills are coming up?", "How is my net worth?"];
const init: AskState = { outcome: null, error: null };

export function AskForm({ locale, enabled, titles }: { locale: string; enabled: boolean; titles: Record<string, string> }) {
  const [state, action, pending] = useActionState(askAction, init);
  const o = state.outcome;
  return (
    <div className="space-y-4">
      <form action={action} className="card space-y-3">
        <label className="label" htmlFor="q">Ask about your money</label>
        <div className="flex flex-wrap gap-2">
          <input id="q" name="q" className="input min-w-0 flex-1" maxLength={300} defaultValue={o?.question ?? ""} placeholder="e.g. How much did we spend on food last month?" required />
          <button className="btn btn-primary" disabled={pending}>{pending ? "Working…" : "Show me"}</button>
        </div>
        {enabled && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="summary" value="yes" defaultChecked /> Also write a short summary in words</label>}
        <p className="text-sm text-ink-soft">Try: {EXAMPLES.map((e, i) => <span key={e}>{i > 0 && " · "}<em>{e}</em></span>)}</p>
      </form>
      <div aria-live="polite" className="space-y-4">
        {state.error && <Notice tone="error">{state.error}</Notice>}
        {o?.message && <Notice tone={o.mode === "ai" ? "info" : "warn"}>{o.message}</Notice>}
        {o && !o.result && o.suggestions.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">{o.suggestions.map((id) => <li key={id}><Link className="card block no-underline hover:border-violet" href={`/reports/library/${id}`}><span className="font-extrabold text-ink">{titles[id] ?? id}</span></Link></li>)}</ul>
        )}
        {o?.result && (
          <>
            {o.summary?.text && <section className="card border-violet" aria-label="AI-written summary"><p className="mb-1 text-sm font-bold text-violet">Written by AI from the figures below. Check the table.</p><p>{o.summary.text}</p></section>}
            {o.summary?.warning && <Notice tone="warn">{o.summary.warning}</Notice>}
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">{o.result.title}</h2><Link className="btn btn-secondary btn-small" href={`/reports/library/${o.reportId}?p=${o.period?.kind}&d=${o.period?.start}`}>Open the full report</Link></div>
            <ReportView r={o.result} locale={locale} />
          </>
        )}
      </div>
    </div>
  );
}
