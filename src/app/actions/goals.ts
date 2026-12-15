"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import * as G from "@/server/goals";
import * as A from "@/server/accounts";
import { parseMoney } from "@/domain/money";
import { isValidISODate } from "@/domain/dates";
import { s, keep, friendly, type FormState } from "@/server/forms";
import type { Repeat } from "@/domain/goals";

const FIELDS = ["kind", "name", "target", "targetDate", "repeat", "months", "essentials", "starting", "account", "visibility", "notes"];
function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }
const msg = (e: unknown) => (e instanceof G.GoalError ? e.message : friendly(e));

function parse(ctx: Awaited<ReturnType<typeof requireCtx>>, fd: FormData, creating: boolean): G.GoalInput | string {
  const kind = s(fd, "kind") as G.GoalKind;
  const accountId = s(fd, "account") || null;
  const currency = accountId ? A.getAccount(ctx, accountId, "details").currency : ctx.household.currency;
  const money = (k: string) => { const raw = s(fd, k); return raw ? parseMoney(raw, currency) : null; };
  const target = money("target"), ess = money("essentials"), start = money("starting");
  if (kind !== "emergency" && (target === null || target <= 0)) return "Enter a target amount, like 1,20,000.";
  if (s(fd, "essentials") && (ess === null || ess <= 0)) return "Enter monthly essential spending as a number, or leave it empty.";
  if (creating && s(fd, "starting") && (start === null || start < 0)) return "Enter the amount already set aside as a number, or leave it empty.";
  const date = s(fd, "targetDate");
  if (date && !isValidISODate(date)) return "Choose a valid date.";
  return {
    name: s(fd, "name"), kind, targetMinor: kind === "emergency" ? null : target, targetDate: kind === "emergency" ? null : date || null, repeat: (kind === "sinking_fund" ? s(fd, "repeat") || "none" : "none") as Repeat,
    targetMonths: kind === "emergency" ? Number(s(fd, "months") || "6") : null, essentialsOverrideMinor: kind === "emergency" ? ess : null, accountId,
    visibility: s(fd, "visibility") === "private" ? "private" : "household", notes: s(fd, "notes") || null, startingMinor: creating ? start ?? 0 : undefined,
  };
}

export async function createGoalAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const values = keep(fd, FIELDS);
  let id: string;
  try { const i = parse(ctx, fd, true); if (typeof i === "string") return { error: i, values }; id = G.createGoal(ctx, i); }
  catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values }; }
  redirect(`/goals/${id}?notice=goal_added`);
}

export async function updateGoalAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const values = keep(fd, FIELDS), id = s(fd, "id");
  try { const i = parse(ctx, fd, false); if (typeof i === "string") return { error: i, values }; G.updateGoal(ctx, id, i); }
  catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values }; }
  redirect(`/goals/${id}?notice=goal_saved`);
}

export async function contributeAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const id = s(fd, "id"); const values = keep(fd, ["amount", "date", "note", "how"]);
  try {
    const g = G.getGoal(ctx, id);
    const amt = parseMoney(s(fd, "amount"), g.currency);
    if (amt === null || amt <= 0) return { error: "Enter an amount greater than zero, like 5,000.", values };
    G.addContribution(ctx, id, { date: s(fd, "date"), amountMinor: amt, direction: s(fd, "how") === "out" ? "out" : "in", note: s(fd, "note") });
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e), values }; }
  redirect(`/goals/${id}?notice=goal_money`);
}

export async function setTotalAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const id = s(fd, "id");
  try {
    const g = G.getGoal(ctx, id); const amt = parseMoney(s(fd, "total"), g.currency);
    if (amt === null || amt < 0) return { error: "Enter the total as a number, like 45,000.", values: { total: s(fd, "total") } };
    G.setSavedTotal(ctx, id, amt);
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e) }; }
  redirect(`/goals/${id}?notice=goal_money`);
}

export async function nextRoundAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const id = s(fd, "id");
  try {
    const g = G.getGoal(ctx, id); const raw = s(fd, "spent"); const amt = raw ? parseMoney(raw, g.currency) : 0;
    if (amt === null || amt < 0) return { error: "Enter what was spent as a number, or leave it empty.", values: { spent: raw } };
    G.startNextRound(ctx, id, amt);
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e) }; }
  redirect(`/goals/${id}?notice=goal_round`);
}

export async function archiveGoalAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id"), arch = s(fd, "archive") === "1";
  try { G.setArchived(ctx, id, arch); } catch (e) { if (isRedirect(e)) throw e; redirect(`/goals/${id}?notice=failed`); }
  redirect(arch ? "/goals?notice=goal_archived" : `/goals/${id}?notice=goal_restored`);
}
export async function deleteGoalAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id");
  try { G.deleteGoal(ctx, id); } catch (e) { if (isRedirect(e)) throw e; redirect(`/goals/${id}?notice=failed`); }
  redirect("/goals?notice=goal_deleted");
}
export async function removeEntryAction(fd: FormData) {
  const ctx = await requireCtx(); const id = s(fd, "id");
  try { G.removeContribution(ctx, id, s(fd, "entry")); } catch (e) { if (isRedirect(e)) throw e; redirect(`/goals/${id}?notice=failed`); }
  redirect(`/goals/${id}?notice=goal_money`);
}
