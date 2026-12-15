"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { previewRestore, restoreBackup, RestoreError, type RestorePlan } from "@/server/restore";

export type PreviewResult = { ok: true; plan: RestorePlan } | { ok: false; error: string };
function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }

export async function previewRestoreAction(text: string): Promise<PreviewResult> {
  const ctx = await requireCtx();
  try { return { ok: true, plan: previewRestore(ctx, String(text)) }; }
  catch (e) { return { ok: false, error: e instanceof RestoreError ? e.message : "That file could not be read as a Hearth backup." }; }
}
export async function restoreAction(text: string): Promise<{ error: string } | undefined> {
  const ctx = await requireCtx();
  try { restoreBackup(ctx, String(text)); }
  catch (e) { if (isRedirect(e)) throw e; return { error: e instanceof RestoreError ? e.message : "The backup could not be restored, and nothing was changed." }; }
  redirect("/accounts?notice=backup_restored");
}
