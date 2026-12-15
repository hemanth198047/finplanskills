import { db } from "./db.ts";
import { listAccounts } from "./accounts.ts";
import { createTransaction, listCategories } from "./transactions.ts";
import { atLeast } from "@/domain/visibility";
import { addDays, isValidISODate, todayIn } from "@/domain/dates";
import { parseMoney } from "@/domain/money";
import type { Ctx } from "./context.ts";

export const MAX_BATCH = 50;
export interface QuickEntry { ref: string; accountId: string; kind: "expense" | "income"; amount: string; date: string; description: string; categoryId?: string | null }
export type QuickResult = { ref: string; ok: true; id: string; duplicate: boolean } | { ref: string; ok: false; error: string };

/** What the offline form needs: only accounts this person can add to, and the category list. Kept on the device for offline use. */
export function quickContext(ctx: Ctx, today = todayIn(ctx.household.time_zone)) {
  return {
    userId: ctx.userId, currency: ctx.household.currency, today,
    accounts: listAccounts(ctx).filter((a) => atLeast(a.level, "edit") && !a.redacted).map((a) => ({ id: a.id, name: a.name, currency: a.currency })),
    categories: listCategories(ctx).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, tier: c.tier })),
  };
}

const REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Saves entries made on the device. Each is checked as if typed in here, and the same reference is never saved twice. */
export function syncQuickEntries(ctx: Ctx, entries: unknown, today = todayIn(ctx.household.time_zone)): QuickResult[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  if (entries.length > MAX_BATCH) throw new Error(`Send at most ${MAX_BATCH} entries at a time.`);
  const out: QuickResult[] = [];
  for (const raw of entries as Partial<QuickEntry>[]) {
    const ref = typeof raw?.ref === "string" ? raw.ref : "";
    const fail = (error: string): QuickResult => ({ ref, ok: false, error });
    if (!REF.test(ref)) { out.push(fail("This entry has no valid reference.")); continue; }
    const dup = db().prepare("SELECT id FROM transactions WHERE household_id=? AND client_ref=?").get(ctx.household.id, ref) as { id: string } | undefined;
    if (dup) { out.push({ ref, ok: true, id: dup.id, duplicate: true }); continue; }
    try {
      if (raw.kind !== "expense" && raw.kind !== "income") throw new Error("Choose money out or money in.");
      if (typeof raw.accountId !== "string") throw new Error("Choose an account.");
      const acct = listAccounts(ctx).find((a) => a.id === raw.accountId && atLeast(a.level, "edit") && !a.redacted);
      if (!acct) throw new Error("That account is no longer available to you.");
      const amount = parseMoney(String(raw.amount ?? ""), acct.currency);
      if (amount === null || amount <= 0) throw new Error("Enter an amount greater than zero.");
      const date = String(raw.date ?? "");
      if (!isValidISODate(date) || date > addDays(today, 1) || date < addDays(today, -3650)) throw new Error("Check the date.");
      const description = String(raw.description ?? "").trim();
      if (description.length > 200) throw new Error("Keep the description under 200 characters.");
      const id = createTransaction(ctx, { accountId: acct.id, kind: raw.kind, amountMinor: amount, date, description, categoryId: typeof raw.categoryId === "string" && raw.categoryId ? raw.categoryId : null, scope: "personal" });
      db().prepare("UPDATE transactions SET client_ref=? WHERE id=?").run(ref, id);
      out.push({ ref, ok: true, id, duplicate: false });
    } catch (e) { out.push(fail(e instanceof Error ? e.message : "Could not save this entry.")); }
  }
  return out;
}
