"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { requestEmail, turnOffEmail, confirmEmail, unsubscribe, EmailError, type Detail } from "@/server/email";
import { smtpMailer } from "@/server/mailer";
import { s } from "@/server/forms";

function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }
const msg = (e: unknown) => (e instanceof EmailError ? e.message : "The email could not be sent, so nothing was turned on. Try again later.");

export async function requestEmailAction(fd: FormData) {
  const ctx = await requireCtx();
  try { await requestEmail(ctx, (s(fd, "detail") as Detail), smtpMailer()); } catch (e) { if (isRedirect(e)) throw e; redirect(`/alerts?emailError=${encodeURIComponent(msg(e))}`); }
  redirect("/alerts?notice=email_sent");
}
export async function turnOffEmailAction() { const ctx = await requireCtx(); turnOffEmail(ctx); redirect("/alerts?notice=email_off"); }
export async function confirmEmailAction(fd: FormData) {
  try { confirmEmail(s(fd, "t")); } catch (e) { if (isRedirect(e)) throw e; redirect(`/email/confirm?e=${encodeURIComponent(e instanceof EmailError ? e.message : "Something went wrong.")}`); }
  redirect("/email/confirm?done=1");
}
export async function unsubscribeAction(fd: FormData) {
  try { unsubscribe(s(fd, "t")); } catch (e) { if (isRedirect(e)) throw e; redirect(`/email/unsubscribe?e=${encodeURIComponent(e instanceof EmailError ? e.message : "Something went wrong.")}`); }
  redirect("/email/unsubscribe?done=1");
}
