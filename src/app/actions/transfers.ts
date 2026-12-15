"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { linkTransfer, dismissPair, unlinkTransfer, TransferLinkError } from "@/server/transfer-links";
import { s } from "@/server/forms";

function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }
const back = (n: string) => redirect(`/transfers?notice=${n}`);
const fail = (e: unknown) => { if (isRedirect(e)) throw e; redirect(`/transfers?error=${encodeURIComponent(e instanceof TransferLinkError ? e.message : "Something went wrong, and nothing was changed.")}`); };

export async function linkAction(fd: FormData) { const ctx = await requireCtx(); try { linkTransfer(ctx, s(fd, "out"), s(fd, "into")); } catch (e) { fail(e); } back("transfer_linked"); }
export async function hideAction(fd: FormData) { const ctx = await requireCtx(); try { dismissPair(ctx, s(fd, "out"), s(fd, "into")); } catch (e) { fail(e); } back("transfer_hidden"); }
export async function unlinkAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id");
  try { unlinkTransfer(ctx, id); } catch (e) { fail(e); }
  redirect(`/transactions/${encodeURIComponent(id)}?notice=transfer_unlinked`);
}
