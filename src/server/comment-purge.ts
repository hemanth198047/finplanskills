import { db } from "./db.ts";

/** Called when the thing a comment is about is deleted. Kept apart from comments.ts so services can import it without a cycle. */
export function purgeComments(type: "transaction" | "goal" | "debt" | "bill", id: string) {
  db().prepare("DELETE FROM comments WHERE target_type=? AND target_id=?").run(type, id);
}
