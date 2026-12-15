"use server";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { createRule, deleteRule, applyRulesToExisting, RuleError } from "@/server/rules";
import { s } from "@/server/forms";
import type { MatchType, RuleDirection } from "@/domain/rules";

function isRedirect(e: unknown) { return typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT"); }
const back = (q: string) => redirect(`/rules?${q}`);
const fail = (e: unknown, fd?: FormData) => { if (isRedirect(e)) throw e; const m = e instanceof RuleError ? e.message : "Something went wrong, and nothing was changed."; const keep = fd ? `&pattern=${encodeURIComponent(s(fd, "pattern"))}&type=${encodeURIComponent(s(fd, "type"))}&dir=${encodeURIComponent(s(fd, "dir"))}&cat=${encodeURIComponent(s(fd, "cat"))}` : ""; back(`error=${encodeURIComponent(m)}${keep}`); };

export async function createRuleAction(fd: FormData) {
  const ctx = await requireCtx();
  try { createRule(ctx, { matchType: s(fd, "type") as MatchType, pattern: s(fd, "pattern"), categoryId: s(fd, "cat"), direction: s(fd, "dir") as RuleDirection }); } catch (e) { fail(e, fd); }
  back("notice=rule_added");
}
export async function deleteRuleAction(fd: FormData) { const ctx = await requireCtx(); try { deleteRule(ctx, s(fd, "id")); } catch (e) { fail(e); } back("notice=rule_deleted"); }
export async function applyRulesAction() {
  const ctx = await requireCtx(); let n = 0;
  try { n = applyRulesToExisting(ctx).updated; } catch (e) { fail(e); }
  back(`applied=${n}`);
}
