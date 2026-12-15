import type { Metadata } from "next";
import { requireCtx, canManageHousehold } from "@/server/context";
import { providerView, PROVIDERS } from "@/server/ai-provider";
import { vaultReady } from "@/integrations/vault";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { Notice, PageHeader } from "@/ui/bits";
import { saveProviderAction, removeProviderAction, testProviderAction } from "@/app/actions/ai";

export const metadata: Metadata = { title: "AI provider" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(), sp = await searchParams, can = canManageHousehold(ctx.role);
  const notice = NOTICES[first(sp.notice) ?? ""], error = first(sp.error), v = providerView(ctx.household.id), ready = vaultReady();
  return (
    <>
      <PageHeader back={{ href: "/reports/ask", label: "Ask Hearth" }} title="AI provider" subtitle="Choose which AI service Ask Hearth talks to, and give it your own key. Your key is stored encrypted and is never shown again." />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {error && <Notice tone="error">{error.slice(0, 300)}</Notice>}
      <section className="card mb-5" aria-label="Current provider">
        <h2 className="text-xl font-bold">Right now</h2>
        {v.source === "none" && <p className="mt-1">No provider yet. Add one below.</p>}
        {v.source === "server" && <p className="mt-1">This household uses the provider the server&rsquo;s owner set up. You can use your own instead below.</p>}
        {v.source === "household" && <p className="mt-1">Using <strong>{PROVIDERS.find((p) => p.id === v.provider)?.label}</strong>{v.model ? <> with model <strong>{v.model}</strong></> : null}. A key ending in <strong>{v.keyHint}</strong> is saved.</p>}
        {can && v.source !== "none" && <div className="mt-3 flex flex-wrap gap-2"><form action={testProviderAction}><button className="btn btn-secondary btn-small">Test connection</button></form>{v.source === "household" && <form action={removeProviderAction}><button className="btn btn-secondary btn-small">Remove my key</button></form>}</div>}
      </section>
      {!can ? <p className="text-ink-soft">An adult in your household can change the provider.</p> : (
        <form action={saveProviderAction} className="card space-y-4" aria-label="Provider settings">
          {!ready && <Notice tone="warn">Keys cannot be saved until whoever runs this server sets an encryption key (<code>TOKEN_ENCRYPTION_KEY</code>).</Notice>}
          <div><label className="label" htmlFor="provider">Provider</label>
            <select id="provider" name="provider" className="input" defaultValue={v.provider}>{PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
            <ul className="mt-1 text-sm text-ink-soft">{PROVIDERS.map((p) => <li key={p.id}><strong>{p.label}:</strong> {p.help}</li>)}</ul></div>
          <div><label className="label" htmlFor="model">Model</label><input id="model" name="model" className="input" defaultValue={v.model} maxLength={80} autoComplete="off" placeholder="e.g. claude-sonnet-5-5" /></div>
          <div><label className="label" htmlFor="url">Service address (only for &ldquo;Another service&rdquo;)</label><input id="url" name="url" className="input" defaultValue={v.provider === "custom" ? v.baseUrl : ""} autoComplete="off" placeholder="https://api.example.com/v1/chat/completions" />
            <p className="mt-1 text-sm text-ink-soft">Must be a public https address. Addresses on private or local networks are refused.</p></div>
          <div><label className="label" htmlFor="key">API key</label><input id="key" name="key" type="password" className="input" autoComplete="off" spellCheck={false} placeholder={v.source === "household" ? `Saved, ending ${v.keyHint}. Leave empty to keep it.` : "Paste your key"} />
            <p className="mt-1 text-sm text-ink-soft">Create the key in your provider&rsquo;s own account page. Use a key with a spending limit, and one that is only for this. Hearth never logs it.</p></div>
          <button className="btn btn-primary" disabled={!ready}>Save provider</button>
        </form>
      )}
      <p className="mt-4 text-sm text-ink-soft">What is sent to the provider is explained on the Ask Hearth page. Whoever holds the key pays the provider for its use.</p>
    </>
  );
}
