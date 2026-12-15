import type { Metadata } from "next";
import { requireCtx, canManageHousehold } from "@/server/context";
import { providerView, listModels, AiError, PROVIDERS } from "@/server/ai-provider";
import { vaultReady } from "@/integrations/vault";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { Notice, PageHeader } from "@/ui/bits";
import { saveProviderAction, removeProviderAction, testProviderAction, setModelAction } from "@/app/actions/ai";

export const metadata: Metadata = { title: "AI provider" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(), sp = await searchParams, can = canManageHousehold(ctx.role);
  const notice = NOTICES[first(sp.notice) ?? ""], error = first(sp.error), v = providerView(ctx.household.id), ready = vaultReady();
  let models: string[] | null = null, modelsError: string | null = null;
  if (can && first(sp.load) === "1" && v.source !== "none") { try { models = await listModels(ctx); } catch (e) { modelsError = e instanceof AiError ? e.message : "The models could not be listed."; } }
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
        {can && v.source !== "none" && <div className="mt-3 flex flex-wrap gap-2"><form action={testProviderAction}><button className="btn btn-secondary btn-small">Test connection</button></form><form method="get"><input type="hidden" name="load" value="1" /><button className="btn btn-secondary btn-small">Load available models</button></form>{v.source === "household" && <form action={removeProviderAction}><button className="btn btn-secondary btn-small">Remove my key</button></form>}</div>}
        {modelsError && <div className="mt-3"><Notice tone="warn">{modelsError}</Notice></div>}
        {models && (models.length === 0 ? <p className="mt-3 text-ink-soft">The service listed no models. {v.provider === "ollama" ? "Pull one first, for example with “ollama pull”, then load again." : "You can still type a model name below."}</p> : (
          <form action={setModelAction} className="mt-3 flex flex-wrap items-end gap-2"><div><label className="label" htmlFor="pick">Choose a model ({models.length} found)</label>
            <select id="pick" name="model" className="input" defaultValue={models.includes(v.model) ? v.model : models[0]}>{models.map((m) => <option key={m} value={m}>{m}</option>)}</select></div><button className="btn btn-primary btn-small">Use this model</button></form>
        ))}
      </section>
      {!can ? <p className="text-ink-soft">An adult in your household can change the provider.</p> : (
        <form action={saveProviderAction} className="card space-y-4" aria-label="Provider settings">
          {!ready && <Notice tone="warn">Keys cannot be saved until whoever runs this server sets an encryption key (<code>TOKEN_ENCRYPTION_KEY</code>).</Notice>}
          <div><label className="label" htmlFor="provider">Provider</label>
            <select id="provider" name="provider" className="input" defaultValue={v.provider}>{PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
            <ul className="mt-1 text-sm text-ink-soft">{PROVIDERS.map((p) => <li key={p.id}><strong>{p.label}:</strong> {p.help}</li>)}</ul></div>
          <div><label className="label" htmlFor="model">Model</label><input id="model" name="model" className="input" list="model-ideas" defaultValue={v.model} maxLength={80} autoComplete="off" placeholder="e.g. claude-sonnet-5-5, or pick from Load available models above" /><datalist id="model-ideas">{(models ?? []).map((m) => <option key={m} value={m} />)}<option value="claude-sonnet-5-5" /><option value="claude-opus-5-5" /><option value="claude-haiku-5-5" /></datalist></div>
          <div><label className="label" htmlFor="url">Service address (for &ldquo;Another service&rdquo; and Ollama)</label><input id="url" name="url" className="input" defaultValue={v.provider === "custom" || v.provider === "ollama" ? v.baseUrl : ""} autoComplete="off" placeholder="https://api.example.com/v1/chat/completions, or http://localhost:11434 for Ollama" />
            <p className="mt-1 text-sm text-ink-soft">Must be a public https address. Addresses on private or local networks are refused{v.privateAllowed ? ", except that this server allows them, so Ollama on your own network works" : ". Ollama on your own computer needs whoever runs the server to allow private addresses (AI_ALLOW_PRIVATE_URLS=1)"}.</p></div>
          <div><label className="label" htmlFor="key">API key (not needed for Ollama)</label><input id="key" name="key" type="password" className="input" autoComplete="off" spellCheck={false} placeholder={v.source === "household" ? `Saved, ending ${v.keyHint}. Leave empty to keep it.` : "Paste your key"} />
            <p className="mt-1 text-sm text-ink-soft">Create the key in your provider&rsquo;s own account page. Use a key with a spending limit, and one that is only for this. Hearth never logs it.</p></div>
          <button className="btn btn-primary" disabled={!ready}>Save provider</button>
        </form>
      )}
      <p className="mt-4 text-sm text-ink-soft">What is sent to the provider is explained on the Ask Hearth page. Whoever holds the key pays the provider for its use.</p>
    </>
  );
}
