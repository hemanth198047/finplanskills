"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import * as C from "@/server/connections";
import { s, friendly, keep, type FormState } from "@/server/forms";

function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }
const msg = (e: unknown) => (e instanceof C.ConnectionError ? e.message : friendly(e));

export async function connectAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  let id: string;
  try {
    id = await C.grantConsent(ctx, { providerId: s(fd, "provider"), institutionId: s(fd, "institution"), durationDays: Number(s(fd, "duration")), acknowledged: s(fd, "agree") === "1" });
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values: keep(fd, ["duration"]) }; }
  redirect(`/connections/${id}?notice=connected`);
}

export async function syncAction(fd: FormData) {
  const ctx = await requireCtx();
  const id = s(fd, "id");
  try { await C.syncConnection(ctx, id, "manual"); } catch (e) {
    if (isRedirect(e)) throw e;
    redirect(`/connections/${id}?notice=failed`);
  }
  redirect(`/connections/${id}?notice=synced`);
}

export async function stopAction(fd: FormData) {
  const ctx = await requireCtx();
  const id = s(fd, "id"), del = s(fd, "deleteData") === "1";
  try { await C.revokeConnection(ctx, id, { deleteData: del }); } catch (e) {
    if (isRedirect(e)) throw e;
    redirect(`/connections/${id}?notice=failed`);
  }
  redirect(`/connections/${id}?notice=${del ? "stopped_deleted" : "stopped"}`);
}
