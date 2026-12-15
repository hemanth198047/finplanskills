"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { askReport, setAiEnabled, AiError, type AskOutcome } from "@/server/ai";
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
