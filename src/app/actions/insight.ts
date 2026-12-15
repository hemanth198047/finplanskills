"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireCtx, SESSION_COOKIE } from "@/server/context";
import { saveAlertSettings, AlertError } from "@/server/alerts";
import { deleteHousehold, deleteMyAccount, DataError } from "@/server/data";
import { parseMoney } from "@/domain/money";
import { s, friendly, type FormState } from "@/server/forms";

function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }

export async function saveAlertsAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const cur = ctx.household.currency;
  const values = { low: s(fd, "low"), large: s(fd, "large") };
  const low = values.low ? parseMoney(values.low, cur) : null, large = values.large ? parseMoney(values.large, cur) : null;
  if (values.low && low === null) return { error: "Enter the low-balance amount as a number, like 5,000, or leave it empty.", values };
  if (values.large && large === null) return { error: "Enter the large-payment amount as a number, like 25,000, or leave it empty.", values };
  try { saveAlertSettings(ctx, { lowBalanceMinor: low, largeSpendMinor: large }); } catch (e) { return { error: e instanceof AlertError ? e.message : friendly(e), values }; }
  return { ok: "Saved. Alerts are checked whenever you open the app." };
}

async function endSession() { const jar = await cookies(); jar.delete(SESSION_COOKIE); }

export async function deleteHouseholdAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  try { deleteHousehold(ctx, s(fd, "password"), s(fd, "name")); } catch (e) { if (isRedirect(e)) throw e; return { error: e instanceof DataError ? e.message : friendly(e) }; }
  redirect("/onboarding");
}
export async function deleteAccountAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  try { deleteMyAccount(ctx, s(fd, "password"), s(fd, "confirm")); } catch (e) { if (isRedirect(e)) throw e; return { error: e instanceof DataError ? e.message : friendly(e) }; }
  await endSession();
  redirect("/");
}
