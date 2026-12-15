"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import * as B from "@/server/bills";
import * as A from "@/server/accounts";
import { parseMoney } from "@/domain/money";
import { isValidISODate } from "@/domain/dates";
import { s, keep, friendly, type FormState } from "@/server/forms";
import type { Frequency } from "@/domain/recurrence";

const FIELDS = ["direction", "name", "kind", "amount", "estimate", "account", "category", "frequency", "startDate", "endDate", "remindDays", "visibility", "notes"];
function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }
const msg = (e: unknown) => (e instanceof B.BillError ? e.message : friendly(e));

function parse(ctx: Awaited<ReturnType<typeof requireCtx>>, fd: FormData): B.BillInput | string {
  const accountId = s(fd, "account") || null;
  const currency = accountId ? A.getAccount(ctx, accountId, "details").currency : ctx.household.currency;
  const amount = parseMoney(s(fd, "amount"), currency);
  if (amount === null || amount <= 0) return "Enter an amount greater than zero, like 1,250 or 899.50.";
  const endDate = s(fd, "endDate");
  if (endDate && !isValidISODate(endDate)) return "Choose a valid last due date, or leave it empty.";
  return {
    name: s(fd, "name"), kind: s(fd, "kind") as B.BillKind, amountMinor: amount, estimate: s(fd, "estimate") === "1", accountId,
    categoryId: s(fd, "category") || null, frequency: s(fd, "frequency") as Frequency, startDate: s(fd, "startDate"), endDate: endDate || null,
    remindDays: Number(s(fd, "remindDays") || "3"), visibility: s(fd, "visibility") === "private" ? "private" : "household", notes: s(fd, "notes") || null,
    direction: s(fd, "direction") === "in" ? "in" : "out",
  };
}

export async function createBillAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const values = keep(fd, FIELDS);
  let id: string;
  try {
    const input = parse(ctx, fd);
    if (typeof input === "string") return { error: input, values };
    id = B.createBill(ctx, input);
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values }; }
  redirect(`/bills/${id}?notice=bill_added`);
}

export async function updateBillAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const values = keep(fd, FIELDS), id = s(fd, "id");
  try {
    const input = parse(ctx, fd);
    if (typeof input === "string") return { error: input, values };
    B.updateBill(ctx, id, input);
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values }; }
  redirect(`/bills/${id}?notice=bill_saved`);
}

export async function pauseAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id"), active = s(fd, "active") === "1";
  try { B.setBillActive(ctx, id, active); } catch (e) { if (isRedirect(e)) throw e; redirect(`/bills/${id}?notice=failed`); }
  redirect(`/bills/${id}?notice=${active ? "bill_resumed" : "bill_paused"}`);
}

export async function deleteBillAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id");
  try { B.deleteBill(ctx, id); } catch (e) { if (isRedirect(e)) throw e; redirect(`/bills/${id}?notice=failed`); }
  redirect("/bills?notice=bill_deleted");
}

export async function settleAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const id = s(fd, "id"), due = s(fd, "due"), how = s(fd, "how");
  const values = keep(fd, ["how", "txn", "account", "date", "amount"]);
  try {
    const bill = B.getBill(ctx, id);
    let action: B.SettleAction;
    if (how === "skip") action = { type: "skip" };
    else if (how === "link") { if (!s(fd, "txn")) return { error: "Pick the transaction that paid it.", values }; action = { type: "link", transactionId: s(fd, "txn") }; }
    else {
      const accountId = s(fd, "account");
      const cur = how === "record" && accountId ? A.getAccount(ctx, accountId, "edit").currency : bill.currency;
      const amt = parseMoney(s(fd, "amount"), cur);
      if (amt === null || amt <= 0) return { error: "Enter the amount you paid, like 2,450.", values };
      const date = s(fd, "date");
      if (!isValidISODate(date)) return { error: "Choose the date you paid.", values };
      if (how === "record") { if (!accountId) return { error: "Choose the account the money came out of.", values }; action = { type: "record", accountId, date, amountMinor: amt }; }
      else action = { type: "mark_paid", date, amountMinor: amt };
    }
    B.settle(ctx, id, due, action);
    redirect(`/bills?notice=${how === "skip" ? "bill_skipped" : "bill_paid"}`);
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values }; }
}

export async function reopenAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id"), due = s(fd, "due");
  try { B.undoSettle(ctx, id, due); } catch (e) { if (isRedirect(e)) throw e; redirect(`/bills/${id}?notice=failed`); }
  redirect(`/bills/${id}?notice=bill_reopened`);
}
