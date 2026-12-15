"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { askReport, setAiEnabled, testProvider, AiError, type AskOutcome } from "@/server/ai";
import { saveProvider, removeProvider, setModel } from "@/server/ai-provider";
import { s } from "@/server/forms";

function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }

export type AskState = { outcome: AskOutcome | null; error: string | null };
export async function askAction(_prev: AskState, fd: FormData): Promise<AskState> {
  const ctx = await requireCtx();
  try { return { outcome: await askReport(ctx, s(fd, "q"), { summary: s(fd, "summary") === "yes" }), error: null }; }
  catch (e) { return { outcome: null, error: e instanceof AiError ? e.message : "Something went wrong, and nothing was changed." }; }
}

export async function setAiAction(fd: FormData) {
  const ctx = await requireCtx(), on = s(fd, "on") === "yes";
  try { setAiEnabled(ctx, on); } catch (e) { if (isRedirect(e)) throw e; redirect(`/reports/ask?error=${encodeURIComponent(e instanceof AiError ? e.message : "Something went wrong, and nothing was changed.")}`); }
  redirect(`/reports/ask?notice=${on ? "ai_on" : "ai_off"}`);
}

const to = (q: string) => redirect(`/ai-settings?${q}`);
const failTo = (e: unknown) => { if (isRedirect(e)) throw e; to(`error=${encodeURIComponent(e instanceof AiError ? e.message : "Something went wrong, and nothing was changed.")}`); };
export async function saveProviderAction(fd: FormData) {
  const ctx = await requireCtx();
  try { saveProvider(ctx, { provider: s(fd, "provider"), model: s(fd, "model"), baseUrl: s(fd, "url"), key: s(fd, "key") }); } catch (e) { failTo(e); }
  to("notice=ai_provider_saved");
}
export async function removeProviderAction() { const ctx = await requireCtx(); try { removeProvider(ctx); } catch (e) { failTo(e); } to("notice=ai_provider_removed"); }
export async function testProviderAction() { const ctx = await requireCtx(); try { await testProvider(ctx); } catch (e) { failTo(e); } to("notice=ai_provider_ok"); }
export async function setModelAction(fd: FormData) { const ctx = await requireCtx(); try { setModel(ctx, s(fd, "model")); } catch (e) { failTo(e); } to("notice=ai_model_saved"); }
