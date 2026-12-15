import type { Metadata } from "next";
import { requireCtx, canManageHousehold } from "@/server/context";
import { aiConfigured, aiEnabled } from "@/server/ai";
import { REPORTS } from "@/server/report-catalog";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import Link from "next/link";
import { Notice, PageHeader } from "@/ui/bits";
import { setAiAction } from "@/app/actions/ai";
import { AskForm } from "./ask-form";

export const metadata: Metadata = { title: "Ask Hearth" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(), sp = await searchParams, can = canManageHousehold(ctx.role);
  const notice = NOTICES[first(sp.notice) ?? ""], error = first(sp.error);
  const enabled = aiEnabled(ctx.household.id), configured = aiConfigured(ctx.household.id);
  const titles = Object.fromEntries(REPORTS.map((r) => [r.id, r.title]));
  return (
    <>
      <PageHeader back={{ href: "/reports", label: "Reports" }} title="Ask Hearth" subtitle="Ask a question in your own words. Hearth finds the right report and shows it. Every number is worked out by plain arithmetic from your records, never by AI." />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {error && <Notice tone="error">{error.slice(0, 300)}</Notice>}
      <AskForm locale={ctx.household.locale} enabled={enabled} titles={titles} />
      <section className="card mt-6" aria-labelledby="ai-h">
        <h2 id="ai-h" className="text-xl font-bold">AI help: {enabled ? "on" : "off"}</h2>
        <p className="mt-1">Without AI, Hearth matches your words to report names. With AI on, it also understands questions like “compare to last quarter” and can write a short summary of a report.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-soft">
          <li>AI never calculates. The report engine does, and any summary that quotes a number the report does not contain is thrown away.</li>
          <li>What leaves Hearth: your question, and for a summary the report&rsquo;s headline figures and category, account or person names. Never your sign-in details, email, or account numbers. Reports built from bank descriptions share only their headline figures.</li>
          <li>It goes to the AI provider this server is set up with, under their terms. Only what you can already see is ever used. A private account of someone else never is.</li>
          <li>A summary is a draft in words. Check it against the table next to it. Hearth is not a financial adviser.</li>
        </ul>
        {!configured && <Notice tone="info">No AI provider is set up yet, so it cannot be turned on. Everything else here works.</Notice>}
        {can && <p className="mt-3"><Link href="/ai-settings" className="btn btn-secondary btn-small">AI provider settings</Link></p>}
        {can ? (
          <form action={setAiAction} className="mt-3"><input type="hidden" name="on" value={enabled ? "no" : "yes"} />
            <button className={enabled ? "btn btn-secondary" : "btn btn-primary"} disabled={!configured && !enabled}>{enabled ? "Turn AI help off" : "Turn AI help on for this household"}</button></form>
        ) : <p className="mt-3 text-ink-soft">An adult in your household can change this.</p>}
      </section>
    </>
  );
}
