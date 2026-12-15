"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import * as Bu from "@/server/budgets";
import { listCategories } from "@/server/transactions";
import { parseMoney } from "@/domain/money";
import { s, friendly, type FormState } from "@/server/forms";

function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }

export async function saveBudgetsAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  try {
    const items: Bu.BudgetItem[] = [];
    for (const c of listCategories(ctx).filter((c) => c.tier !== "income")) {
      const raw = s(fd, `amt_${c.id}`);
      if (!raw) { items.push({ categoryId: c.id, amountMinor: null, rollover: false }); continue; }
      const amt = parseMoney(raw, ctx.household.currency);
      if (amt === null || amt <= 0) return { error: `Check the amount for ${c.name}. Use a number like 8,000, or leave it empty for no budget.` };
      items.push({ categoryId: c.id, amountMinor: amt, rollover: s(fd, `roll_${c.id}`) === "1" });
    }
    Bu.saveBudgets(ctx, items, Number(s(fd, "warn") || "80"));
  } catch (e) { if (isRedirect(e)) throw e; return { error: e instanceof Bu.BudgetError ? e.message : friendly(e) }; }
  redirect("/budgets?notice=budgets_saved");
}
