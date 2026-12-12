import { db, nowIso } from "./db.ts";

/** Never pass tokens, credentials, account numbers or transaction details in `detail`. */
export function audit(e: { householdId?: string | null; userId?: string | null; action: string; targetType?: string; targetId?: string; detail?: string }) {
  db().prepare("INSERT INTO audit_events(household_id,actor_user_id,action,target_type,target_id,detail,at) VALUES (?,?,?,?,?,?,?)")
    .run(e.householdId ?? null, e.userId ?? null, e.action, e.targetType ?? null, e.targetId ?? null, e.detail ?? null, nowIso());
}
