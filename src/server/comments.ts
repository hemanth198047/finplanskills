import { db, newId, nowIso } from "./db.ts";
import { audit } from "./audit.ts";
import { getAccount, NotFoundError, ForbiddenError } from "./accounts.ts";
import { getGoal } from "./goals.ts";
import { getDebt } from "./debts.ts";
import { getBill } from "./bills.ts";
import type { Ctx } from "./context.ts";

export type CommentTarget = "transaction" | "goal" | "debt" | "bill";
export const TARGETS: CommentTarget[] = ["transaction", "goal", "debt", "bill"];
export class CommentError extends Error {}

/** A comment can only be read or written by someone who can already see the thing it is about. Otherwise: not found. */
function assertVisible(ctx: Ctx, type: CommentTarget, id: string) {
  try {
    switch (type) {
      case "transaction": {
        const r = db().prepare("SELECT account_id FROM transactions WHERE id=? AND household_id=?").get(id, ctx.household.id) as { account_id: string } | undefined;
        if (!r) throw new NotFoundError();
        getAccount(ctx, r.account_id, "details"); return;
      }
      case "goal": getGoal(ctx, id); return;
      case "debt": getDebt(ctx, id); return;
      case "bill": getBill(ctx, id); return;
    }
  } catch { throw new NotFoundError("That item"); }
}

export interface CommentView { id: string; body: string; created_at: string; member_name: string; mine: boolean }

export function listComments(ctx: Ctx, type: CommentTarget, id: string): CommentView[] {
  if (!TARGETS.includes(type)) throw new NotFoundError();
  assertVisible(ctx, type, id);
  const rows = db().prepare(
    `SELECT c.id, c.body, c.created_at, c.member_id, m.display_name member_name FROM comments c JOIN members m ON m.id=c.member_id
     WHERE c.household_id=? AND c.target_type=? AND c.target_id=? ORDER BY c.created_at`,
  ).all(ctx.household.id, type, id) as { id: string; body: string; created_at: string; member_id: string; member_name: string }[];
  return rows.map((r) => ({ id: r.id, body: r.body, created_at: r.created_at, member_name: r.member_name, mine: r.member_id === ctx.memberId }));
}

export function addComment(ctx: Ctx, type: CommentTarget, id: string, body: string) {
  if (!TARGETS.includes(type)) throw new NotFoundError();
  assertVisible(ctx, type, id);
  const text = body.trim();
  if (!text) throw new CommentError("Write something first.");
  if (text.length > 1000) throw new CommentError("Keep comments under 1,000 characters.");
  const cid = newId();
  db().prepare("INSERT INTO comments(id,household_id,member_id,target_type,target_id,body,created_at) VALUES (?,?,?,?,?,?,?)").run(cid, ctx.household.id, ctx.memberId, type, id, text, nowIso());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "comment.added", targetType: type, targetId: id }); // never the text
  return cid;
}

export function deleteComment(ctx: Ctx, commentId: string) {
  const c = db().prepare("SELECT member_id, target_type, target_id FROM comments WHERE id=? AND household_id=?").get(commentId, ctx.household.id) as { member_id: string; target_type: CommentTarget; target_id: string } | undefined;
  if (!c) throw new NotFoundError("That comment");
  assertVisible(ctx, c.target_type, c.target_id);
  if (c.member_id !== ctx.memberId) throw new ForbiddenError("You can only delete your own comments.");
  db().prepare("DELETE FROM comments WHERE id=?").run(commentId);
  return { type: c.target_type, id: c.target_id };
}

export function commentCount(ctx: Ctx, type: CommentTarget, id: string): number {
  return (db().prepare("SELECT COUNT(*) c FROM comments WHERE household_id=? AND target_type=? AND target_id=?").get(ctx.household.id, type, id) as { c: number }).c;
}
