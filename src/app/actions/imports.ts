"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import * as I from "@/server/imports";
import { s, friendly, type FormState } from "@/server/forms";
import type { ImportSettings } from "@/domain/importer";

function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }
const friendlyImport = (e: unknown) => (e instanceof I.ImportError ? e.message : friendly(e));

export async function stageAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const accountId = s(fd, "account");
  const file = fd.get("file");
  if (!accountId) return { error: "Choose which account this statement belongs to." };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a statement file to upload.", values: { account: accountId } };
  let id: string;
  try { id = await I.stageImport(ctx, accountId, file.name, new Uint8Array(await file.arrayBuffer())); }
  catch (e) { if (isRedirect(e)) throw e; return { error: friendlyImport(e), values: { account: accountId } }; }
  redirect(`/import/${id}`);
}

const col = (fd: FormData, k: string) => { const v = Number(s(fd, k)); return Number.isInteger(v) ? v : -1; };
export async function remapAction(fd: FormData) {
  const ctx = await requireCtx();
  const id = s(fd, "id");
  const style = s(fd, "style");
  const settings: ImportSettings = {
    headerRow: Math.max(Number(s(fd, "headerRow")) - 1, -1), dateCol: col(fd, "dateCol"), descCol: col(fd, "descCol"),
    debitCol: style === "split" ? col(fd, "debitCol") : -1, creditCol: style === "split" ? col(fd, "creditCol") : -1,
    amountCol: style === "single" ? col(fd, "amountCol") : -1, typeCol: style === "single" ? col(fd, "typeCol") : -1,
    balanceCol: col(fd, "balanceCol"), dateFormat: s(fd, "dateFormat") as ImportSettings["dateFormat"], positiveMeans: s(fd, "positiveMeans") as "in" | "out",
  };
  try { I.saveSettings(ctx, id, settings); } catch { redirect(`/import/${id}?notice=failed`); }
  redirect(`/import/${id}?notice=mapped`);
}

export async function commitAction(fd: FormData) {
  const ctx = await requireCtx();
  const id = s(fd, "id");
  const include = new Set<number>(), categories = new Map<number, string>();
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("inc_")) include.add(Number(k.slice(4)));
    else if (k.startsWith("cat_") && String(v)) categories.set(Number(k.slice(4)), String(v));
  }
  try { I.commitImport(ctx, id, { include, categories, updateBalance: s(fd, "updateBalance") === "1", checkedAgainstStatement: s(fd, "checked") === "1" }); }
  catch { redirect(`/import/${id}?notice=failed`); }
  redirect(`/import/${id}/done`);
}

export async function cancelImportAction(fd: FormData) {
  const ctx = await requireCtx();
  const id = s(fd, "id");
  let account = "";
  try { const b = I.getBatchRow(ctx, id); account = b.account_id; I.cancelImport(ctx, id); } catch { redirect("/accounts?notice=failed"); }
  redirect(`/accounts/${account}`);
}

export async function undoImportAction(fd: FormData) {
  const ctx = await requireCtx();
  const id = s(fd, "id");
  let account = "";
  try { account = I.getBatchRow(ctx, id).account_id; I.undoImport(ctx, id); } catch { redirect("/accounts?notice=failed"); }
  redirect(`/accounts/${account}?notice=undone`);
}
