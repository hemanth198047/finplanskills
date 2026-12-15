import { lookup } from "node:dns/promises";
import { db, nowIso } from "./db.ts";
import { audit } from "./audit.ts";
import { canManageHousehold, type Ctx } from "./context.ts";
import { encrypt, decrypt, vaultReady } from "@/integrations/vault";
import { checkAiUrl, isPrivateHost } from "@/domain/ai-url";

export class AiError extends Error {}
export interface AiClient { complete(a: { system: string; user: string; maxTokens: number }): Promise<string> }
export type ProviderId = "anthropic" | "openai" | "custom";
export const PROVIDERS: { id: ProviderId; label: string; url: string; needsModel: boolean; help: string }[] = [
  { id: "anthropic", label: "Anthropic (Claude)", url: "https://api.anthropic.com/v1/messages", needsModel: false, help: "Model is optional. Leave it empty for the default." },
  { id: "openai", label: "OpenAI", url: "https://api.openai.com/v1/chat/completions", needsModel: true, help: "Type the model name your account can use." },
  { id: "custom", label: "Another service (OpenAI-compatible)", url: "", needsModel: true, help: "Any service that follows the OpenAI chat format. Give its https address and model." },
];
const allowPrivate = () => process.env.AI_ALLOW_PRIVATE_URLS === "1";

export interface ProviderConfig { provider: ProviderId; model: string; baseUrl: string; key: string; source: "household" | "server" }
export interface ProviderView { provider: ProviderId; model: string; baseUrl: string; keyHint: string; source: "household" | "server" | "none" }

let injected: AiClient | null = null;
/** Tests inject a fake client. */
export function setAiClient(c: AiClient | null) { injected = c; }

type Row = { provider: ProviderId; model: string; base_url: string; key_enc: string; key_hint: string };
const row = (hid: string) => db().prepare("SELECT provider,model,base_url,key_enc,key_hint FROM ai_provider WHERE household_id=?").get(hid) as Row | undefined;

/** The household's own provider wins; otherwise the server's environment (ANTHROPIC_API_KEY) if the host set one. */
export function resolveConfig(householdId: string): ProviderConfig | null {
  const r = row(householdId);
  if (r) { try { return { provider: r.provider, model: r.model, baseUrl: r.base_url, key: decrypt(r.key_enc, householdId), source: "household" }; } catch { return null; } }
  const k = process.env.ANTHROPIC_API_KEY;
  return k ? { provider: "anthropic", model: process.env.AI_MODEL || "", baseUrl: process.env.AI_API_URL || "", key: k, source: "server" } : null;
}
export const aiConfigured = (householdId: string) => injected !== null || resolveConfig(householdId) !== null;
/** What the settings page may show. The key itself never leaves this module. */
export function providerView(householdId: string): ProviderView {
  const r = row(householdId);
  if (r) return { provider: r.provider, model: r.model, baseUrl: r.base_url, keyHint: r.key_hint, source: "household" };
  if (process.env.ANTHROPIC_API_KEY) return { provider: "anthropic", model: process.env.AI_MODEL || "", baseUrl: "", keyHint: "", source: "server" };
  return { provider: "anthropic", model: "", baseUrl: "", keyHint: "", source: "none" };
}

export interface ProviderInput { provider: string; model: string; baseUrl: string; key: string }
export function saveProvider(ctx: Ctx, i: ProviderInput) {
  if (!canManageHousehold(ctx.role)) throw new AiError("Only adults in the household can change this.");
  if (!vaultReady()) throw new AiError("Saving a key needs an encryption key on the server (TOKEN_ENCRYPTION_KEY). Ask whoever runs this app to set it.");
  const def = PROVIDERS.find((p) => p.id === i.provider); if (!def) throw new AiError("Choose a provider from the list.");
  const model = i.model.trim(); if (model.length > 80 || /[\s"'\\<>]/.test(model)) throw new AiError("The model name looks wrong. It is usually one word like claude-sonnet-5-5.");
  if (def.needsModel && !model) throw new AiError("Type the model name for this provider.");
  let baseUrl = "";
  if (def.id === "custom") { const c = checkAiUrl(i.baseUrl, allowPrivate()); if (!c.ok) throw new AiError(c.reason); baseUrl = c.url; }
  const old = row(ctx.household.id), key = i.key.trim();
  if (!key && !old) throw new AiError("Paste the provider's API key.");
  if (key && (key.length < 8 || key.length > 400 || /\s/.test(key))) throw new AiError("That does not look like an API key. Paste just the key, with no spaces.");
  const keyEnc = key ? encrypt(key, ctx.household.id) : old!.key_enc, hint = key ? key.slice(-4) : old!.key_hint;
  db().prepare(`INSERT INTO ai_provider(household_id,provider,model,base_url,key_enc,key_hint,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(household_id) DO UPDATE SET provider=excluded.provider, model=excluded.model, base_url=excluded.base_url, key_enc=excluded.key_enc, key_hint=excluded.key_hint, updated_by=excluded.updated_by, updated_at=excluded.updated_at`)
    .run(ctx.household.id, def.id, model, baseUrl, keyEnc, hint, ctx.memberId, nowIso());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "ai.provider_saved", detail: def.id });
}
export function removeProvider(ctx: Ctx) {
  if (!canManageHousehold(ctx.role)) throw new AiError("Only adults in the household can change this.");
  db().prepare("DELETE FROM ai_provider WHERE household_id=?").run(ctx.household.id);
  if (!resolveConfig(ctx.household.id)) db().prepare("UPDATE ai_settings SET enabled=0 WHERE household_id=?").run(ctx.household.id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "ai.provider_removed" });
}

/** DNS can point a public-looking name at a private machine, so check what it resolves to just before calling. */
async function assertPublic(url: string) {
  if (allowPrivate()) return;
  const host = new URL(url).hostname;
  if (isPrivateHost(host)) throw new AiError("That address points to a private or local machine, which this server will not call.");
  let addrs: { address: string }[];
  try { addrs = await lookup(host, { all: true }); } catch { throw new AiError("The AI service address could not be found."); }
  if (addrs.some((a) => isPrivateHost(a.address))) throw new AiError("That address points to a private or local machine, which this server will not call.");
}

/** Provider calls. The key goes only in a header. Errors never include the request or the response body. */
function realClient(c: ProviderConfig): AiClient {
  return {
    async complete({ system, user, maxTokens }) {
      const def = PROVIDERS.find((p) => p.id === c.provider)!;
      const url = c.baseUrl || def.url;
      await assertPublic(url);
      const anth = c.provider === "anthropic";
      const headers: Record<string, string> = anth ? { "content-type": "application/json", "x-api-key": c.key, "anthropic-version": "2023-06-01" } : { "content-type": "application/json", authorization: `Bearer ${c.key}` };
      const model = c.model || (anth ? "claude-sonnet-5-5" : "");
      const body = anth ? { model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }
        : { model, [c.provider === "openai" ? "max_completion_tokens" : "max_tokens"]: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content: user }] };
      let res: Response;
      try { res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000), redirect: "error" }); }
      catch { throw new AiError("The AI service could not be reached. Nothing was changed."); }
      if (!res.ok) throw new AiError(res.status === 401 || res.status === 403 ? "The AI service did not accept the key (code " + res.status + "). Check the key in AI settings." : `The AI service said no (code ${res.status}). Nothing was changed.`);
      const j = (await res.json().catch(() => null)) as any;
      const text: string = anth ? (j?.content ?? []).filter((x: any) => x?.type === "text").map((x: any) => x.text ?? "").join("") : (j?.choices?.[0]?.message?.content ?? "");
      if (typeof text !== "string" || !text) throw new AiError("The AI service sent back nothing usable.");
      return text;
    },
  };
}
export function clientFor(householdId: string): AiClient {
  if (injected) return injected;
  const c = resolveConfig(householdId);
  if (!c) throw new AiError("AI is not set up yet. An adult can add a provider in AI settings.");
  return realClient(c);
}
