"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import * as D from "@/server/debts";
import { parseMoney } from "@/domain/money";
import { s, keep, friendly, type FormState } from "@/server/forms";

const FIELDS = ["name", "kind", "lender", "balance", "rate", "payment", "dueDay", "account", "visibility", "notes"];
function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }
const msg = (e: unknown) => (e instanceof D.DebtError ? e.message : friendly(e));

/** "8.5", "8.5%" and "8,5" all mean 8.5% a year. Returns basis points. */
function parseRate(raw: string): number | null {
  const t = raw.replace(/[%\s]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

async function parse(ctx: Awaited<ReturnType<typeof requireCtx>>, fd: FormData): Promise<D.DebtInputForm | string> {
  const cur = ctx.household.currency;
  const balance = parseMoney(s(fd, "balance"), cur), payment = parseMoney(s(fd, "payment") || "0", cur), rate = parseRate(s(fd, "rate") || "0");
  if (balance === null || balance < 0) return "Enter how much is still owed as a number, like 4,50,000.";
  if (payment === null || payment < 0) return "Enter the monthly payment as a number, like 12,500.";
  if (rate === null) return "Enter the yearly interest rate as a number, like 9.5.";
  const day = s(fd, "dueDay");
  return { name: s(fd, "name"), kind: s(fd, "kind") as D.DebtKind, lender: s(fd, "lender") || null, balanceMinor: balance, rateBp: rate, paymentMinor: payment, dueDay: day ? Number(day) : null,
    accountId: s(fd, "account") || null, visibility: s(fd, "visibility") === "private" ? "private" : "household", notes: s(fd, "notes") || null };
}

export async function createDebtAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const values = keep(fd, FIELDS); let id: string;
  try { const i = await parse(ctx, fd); if (typeof i === "string") return { error: i, values }; id = D.createDebt(ctx, i); }
  catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values }; }
  redirect(`/debts/${id}?notice=debt_added`);
}
export async function updateDebtAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const values = keep(fd, FIELDS), id = s(fd, "id");
  try { const i = await parse(ctx, fd); if (typeof i === "string") return { error: i, values }; D.updateDebt(ctx, id, i); }
  catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values }; }
  redirect(`/debts/${id}?notice=debt_saved`);
}
export async function balanceAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const id = s(fd, "id");
  try {
    const b = parseMoney(s(fd, "balance"), ctx.household.currency);
    if (b === null || b < 0) return { error: "Enter how much is owed today as a number, like 4,20,000.", values: { balance: s(fd, "balance") } };
    D.updateBalance(ctx, id, b);
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e) }; }
  redirect(`/debts/${id}?notice=debt_balance`);
}
export async function archiveDebtAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id"), arch = s(fd, "archive") === "1";
  try { D.setArchived(ctx, id, arch); } catch (e) { if (isRedirect(e)) throw e; redirect(`/debts/${id}?notice=failed`); }
  redirect(arch ? "/debts?notice=debt_archived" : `/debts/${id}?notice=debt_restored`);
}
export async function deleteDebtAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id");
  try { D.deleteDebt(ctx, id); } catch (e) { if (isRedirect(e)) throw e; redirect(`/debts/${id}?notice=failed`); }
  redirect("/debts?notice=debt_deleted");
}
