"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import * as A from "@/server/accounts";
import * as T from "@/server/transactions";
import { parseMoney } from "@/domain/money";
import { isValidISODate } from "@/domain/dates";
import { s, keep, friendly, type FormState } from "@/server/forms";
import type { Scope, TxKind } from "@/domain/types";

const KINDS = ["expense", "income", "refund", "lend", "borrow", "repay", "transfer"] as const;
const FIELDS = ["type", "amount", "account", "toAccount", "date", "description", "category", "payer", "scope", "notes", "counterparty", "direction"];
function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }

export async function createTxAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const values = keep(fd, FIELDS);
  const type = s(fd, "type") as (typeof KINDS)[number];
  if (!KINDS.includes(type)) return { error: "Choose what kind of entry this is.", values };
  const date = s(fd, "date");
  if (!isValidISODate(date)) return { error: "Choose a valid date.", values };
  const accountId = s(fd, "account");
  if (!accountId) return { error: "Choose an account. If you do not have one yet, add it under Accounts.", values };
  try {
    const acct = A.getAccount(ctx, accountId, "edit");
    const amount = parseMoney(s(fd, "amount"), acct.currency);
    if (amount === null || amount <= 0) return { error: "Enter an amount greater than zero, like 450 or 1,250.50.", values };
    if (type === "transfer") {
      const to = s(fd, "toAccount");
      if (!to) return { error: "Choose the account the money went to.", values };
      T.createTransfer(ctx, { fromAccountId: accountId, toAccountId: to, amountMinor: amount, date, notes: s(fd, "notes") });
    } else {
      const description = s(fd, "description");
      if ((type === "lend" || type === "borrow" || type === "repay") && !s(fd, "counterparty")) return { error: "Say who the money was lent to, borrowed from, or repaid.", values };
      const direction = s(fd, "direction") === "in" ? "in" : "out";
      if (s(fd, "confirmDuplicate") !== "1") {
        const dups = T.duplicateWarnings(ctx, { accountId, kind: type, amountMinor: amount, direction, date, description });
        if (dups.length) return { warning: "This looks the same as an entry you already have: same account, amount and day. Is it a different purchase?", values };
      }
      T.createTransaction(ctx, {
        accountId, kind: type, direction, amountMinor: amount, date, description: description || ({ expense: "Expense", income: "Income", refund: "Refund", lend: "Money lent", borrow: "Money borrowed", repay: "Repayment" } as Record<string, string>)[type],
        categoryId: s(fd, "category") || null, payerMemberId: s(fd, "payer") || ctx.memberId,
        scope: s(fd, "scope") === "shared" ? "shared" : "personal", notes: s(fd, "notes"), counterparty: s(fd, "counterparty"),
      });
    }
  } catch (e) { if (isRedirect(e)) throw e; return { error: friendly(e), values }; }
  redirect("/transactions?notice=added");
}

export async function updateTxAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const id = s(fd, "id");
  const date = s(fd, "date");
  try {
    const row = T.listTransactions(ctx, {}).find((t) => t.id === id);
    if (!row) return { error: "That transaction was not found." };
    const patch: T.TxPatch = {
      description: s(fd, "description"), categoryId: s(fd, "category") || null, scope: (s(fd, "scope") === "shared" ? "shared" : "personal") as Scope,
      notes: s(fd, "notes"), payerMemberId: s(fd, "payer") || null,
    };
    if (!row.transfer_group_id) {
      if (!isValidISODate(date)) return { error: "Choose a valid date." };
      patch.date = date;
      const amt = parseMoney(s(fd, "amount"), row.currency);
      if (amt === null || amt <= 0) return { error: "Enter an amount greater than zero." };
      patch.amountMinor = amt;
    }
    T.updateTransaction(ctx, id, patch);
  } catch (e) { return { error: friendly(e) }; }
  redirect("/transactions?notice=updated");
}

export async function deleteTxAction(fd: FormData) {
  const ctx = await requireCtx();
  try { T.deleteTransaction(ctx, s(fd, "id")); } catch { redirect("/transactions?notice=forbidden"); }
  redirect("/transactions?notice=deleted");
}
export type { TxKind };
