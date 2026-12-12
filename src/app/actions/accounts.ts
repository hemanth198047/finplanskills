"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import * as A from "@/server/accounts";
import { parseMoney } from "@/domain/money";
import { todayIn } from "@/domain/dates";
import { s, keep, friendly, type FormState } from "@/server/forms";
import type { AccountKind, Visibility } from "@/domain/types";

const KINDS: AccountKind[] = ["cash", "bank", "card", "deposit", "loan", "investment", "asset", "other"];
const VIS: Visibility[] = ["private", "totals_only", "selected_details", "shared_details"];

export async function createAccountAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const values = keep(fd, ["name", "kind", "balance", "visibility", "currency"]);
  const name = s(fd, "name"), kind = s(fd, "kind") as AccountKind, currency = s(fd, "currency") || ctx.household.currency;
  if (!name) return { error: "Give the account a name, like “Salary account”.", values };
  if (!KINDS.includes(kind)) return { error: "Choose what kind of account this is.", values };
  const bal = s(fd, "balance") === "" ? 0 : parseMoney(s(fd, "balance"), currency);
  if (bal === null) return { error: "We could not read that balance. Try a number like 12,500.50.", values };
  // People type what they owe as a positive number; we store liabilities as negative.
  const opening = kind === "card" || kind === "loan" ? -Math.abs(bal) : bal;
  const vis = s(fd, "visibility") as Visibility;
  try {
    const id = A.createAccount(ctx, { name, kind, currency, openingBalanceMinor: opening, openingDate: todayIn(ctx.household.time_zone), visibility: VIS.includes(vis) ? vis : undefined });
    redirect(`/accounts/${id}?notice=added`);
  } catch (e) { if (isRedirect(e)) throw e; return { error: friendly(e), values }; }
}
function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }

export async function updateBalanceAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const id = s(fd, "id");
  try {
    const a = A.getAccount(ctx, id, "edit");
    if (s(fd, "mode") === "same") A.confirmBalance(ctx, id);
    else {
      const v = parseMoney(s(fd, "balance"), a.currency);
      if (v === null) return { error: "We could not read that balance. Try a number like 12,500.50." };
      A.setCurrentBalance(ctx, id, a.kind === "card" || a.kind === "loan" ? -Math.abs(v) : v);
    }
  } catch (e) { return { error: friendly(e) }; }
  redirect(`/accounts/${id}?notice=balance`);
}

export async function sharingAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const id = s(fd, "id"), vis = s(fd, "visibility") as Visibility;
  if (!VIS.includes(vis)) return { error: "Choose who can see this account." };
  const grants: { memberId: string; level: "totals" | "details" | "edit" }[] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("grant_")) continue;
    const level = String(v);
    if (level === "details" || level === "edit" || level === "totals") grants.push({ memberId: k.slice(6), level });
  }
  try { A.updateAccountSharing(ctx, id, vis, grants); } catch (e) { return { error: friendly(e) }; }
  redirect(`/accounts/${id}?notice=sharing`);
}

export async function archiveAccountAction(fd: FormData) {
  const ctx = await requireCtx();
  const id = s(fd, "id"), arch = s(fd, "archive") === "1";
  try { A.archiveAccount(ctx, id, arch); } catch { redirect("/accounts?notice=failed"); }
  redirect(`/accounts?notice=${arch ? "archived" : "restored"}`);
}
export async function deleteAccountAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const id = s(fd, "id");
  if (s(fd, "confirm").toLowerCase() !== "delete") return { error: "Type the word delete to confirm. This permanently removes the account and all its transactions." };
  try { A.deleteAccount(ctx, id); } catch (e) { return { error: friendly(e) }; }
  redirect("/accounts?notice=deleted");
}
export async function renameAccountAction(fd: FormData) {
  const ctx = await requireCtx();
  const id = s(fd, "id"), name = s(fd, "name");
  if (name) { try { A.renameAccount(ctx, id, name); } catch { redirect(`/accounts/${id}?notice=failed`); } }
  redirect(`/accounts/${id}?notice=updated`);
}
