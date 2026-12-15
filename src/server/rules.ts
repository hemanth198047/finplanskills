import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { listAccounts } from "./accounts.ts";
import { canManageHousehold, type Ctx } from "./context.ts";
import { atLeast } from "@/domain/visibility";
import { firstMatch, matches, normalize, type MatchType, type RuleDirection, type Rule } from "@/domain/rules";

export class RuleError extends Error {}
export const MAX_RULES = 200;
export interface RuleView extends Rule { active: boolean; hits: number; categoryName: string; categoryEmoji: string; created_by: string }
export interface RuleInput { matchType: MatchType; pattern: string; categoryId: string; direction: RuleDirection; priority?: number }

function rows(householdId: string, onlyActive: boolean) {
  return db().prepare(
    `SELECT r.id, r.match_type matchType, r.pattern, r.category_id categoryId, r.direction, r.priority, r.active, r.hits, r.created_by, c.name categoryName, c.emoji categoryEmoji
     FROM category_rules r JOIN categories c ON c.id=r.category_id WHERE r.household_id=? ${onlyActive ? "AND r.active=1" : ""} ORDER BY r.priority, r.created_at`,
  ).all(householdId) as unknown as (Omit<RuleView, "active"> & { active: number })[];
}
export function listRules(ctx: Ctx): RuleView[] { return rows(ctx.household.id, false).map((r) => ({ ...r, active: !!r.active })); }
const activeRules = (householdId: string): Rule[] => rows(householdId, true);

function check(ctx: Ctx, i: RuleInput) {
  if (!canManageHousehold(ctx.role)) throw new RuleError("Only adults in the household can change rules.");
  if (!["contains", "starts_with", "equals"].includes(i.matchType)) throw new RuleError("Choose how the text should match.");
  if (!["any", "in", "out"].includes(i.direction)) throw new RuleError("Choose money in, money out, or either.");
  const p = normalize(i.pattern);
  if (p.length < 2 || p.length > 80) throw new RuleError("Enter between 2 and 80 characters to look for.");
  if (!db().prepare("SELECT 1 FROM categories WHERE id=? AND household_id=?").get(i.categoryId, ctx.household.id)) throw new RuleError("Choose one of your categories.");
  return p;
}

export function createRule(ctx: Ctx, i: RuleInput): string {
  const p = check(ctx, i);
  const n = (db().prepare("SELECT COUNT(*) c FROM category_rules WHERE household_id=?").get(ctx.household.id) as { c: number }).c;
  if (n >= MAX_RULES) throw new RuleError(`You can have up to ${MAX_RULES} rules. Remove ones you no longer need.`);
  if (db().prepare("SELECT 1 FROM category_rules WHERE household_id=? AND pattern=? AND match_type=? AND direction=?").get(ctx.household.id, p, i.matchType, i.direction)) throw new RuleError("You already have a rule for that text.");
  const id = newId();
  db().prepare("INSERT INTO category_rules(id,household_id,created_by,match_type,pattern,category_id,direction,priority,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(id, ctx.household.id, ctx.memberId, i.matchType, p, i.categoryId, i.direction, i.priority ?? 100, nowIso());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "rule.created", targetType: "rule", targetId: id });
  return id;
}
export function updateRule(ctx: Ctx, id: string, i: RuleInput & { active?: boolean }) {
  const p = check(ctx, i);
  const r = db().prepare("UPDATE category_rules SET match_type=?, pattern=?, category_id=?, direction=?, priority=?, active=? WHERE id=? AND household_id=?")
    .run(i.matchType, p, i.categoryId, i.direction, i.priority ?? 100, i.active === false ? 0 : 1, id, ctx.household.id) as { changes: number };
  if (!r.changes) throw new RuleError("That rule was not found.");
}
export function deleteRule(ctx: Ctx, id: string) {
  if (!canManageHousehold(ctx.role)) throw new RuleError("Only adults in the household can change rules.");
  db().prepare("DELETE FROM category_rules WHERE id=? AND household_id=?").run(id, ctx.household.id);
}

/** The category a new entry would get, or null. Used when an entry is created without one. Counts a hit. */
export function categoryFor(householdId: string, description: string, amountMinor: number, count = true): string | null {
  const m = firstMatch(activeRules(householdId), { description, amountMinor });
  if (m && count) db().prepare("UPDATE category_rules SET hits=hits+1 WHERE id=?").run(m.id);
  return m?.categoryId ?? null;
}

interface Cand { id: string; description: string; amount_minor: number; date: string }
function uncategorised(ctx: Ctx, limit = 20000): Cand[] {
  const ids = listAccounts(ctx).filter((a) => atLeast(a.level, "edit") && !a.redacted && !a.simulated).map((a) => a.id);
  if (!ids.length) return [];
  return db().prepare(
    `SELECT id, description, amount_minor, date FROM transactions WHERE household_id=? AND category_id IS NULL AND kind IN ('income','expense') AND account_id IN (${ids.map(() => "?").join(",")}) ORDER BY date DESC LIMIT ?`,
  ).all(ctx.household.id, ...ids, limit) as unknown as Cand[];
}

/** What a rule (saved or not) would catch among entries with no category that this person can edit. Changes nothing. */
export function previewRule(ctx: Ctx, i: Pick<RuleInput, "matchType" | "pattern" | "direction">) {
  const p = normalize(i.pattern);
  if (p.length < 2) return { count: 0, samples: [] as Cand[] };
  const hit = uncategorised(ctx).filter((t) => matches({ matchType: i.matchType, pattern: p, direction: i.direction }, { description: t.description, amountMinor: t.amount_minor }));
  return { count: hit.length, samples: hit.slice(0, 5) };
}

/** Files entries with no category under the first rule that matches. Never changes an entry that already has a category. */
export function applyRulesToExisting(ctx: Ctx): { updated: number } {
  if (!canManageHousehold(ctx.role)) throw new RuleError("Only adults in the household can apply rules.");
  const rules = activeRules(ctx.household.id), d = db();
  let updated = 0;
  tx(d, () => {
    const up = d.prepare("UPDATE transactions SET category_id=?, updated_at=? WHERE id=? AND category_id IS NULL"), hit = d.prepare("UPDATE category_rules SET hits=hits+1 WHERE id=?"), now = nowIso();
    for (const t of uncategorised(ctx)) {
      const m = firstMatch(rules, { description: t.description, amountMinor: t.amount_minor });
      if (m) { const r = up.run(m.categoryId, now, t.id) as { changes: number }; if (r.changes) { updated++; hit.run(m.id); } }
    }
    audit({ householdId: ctx.household.id, userId: ctx.userId, action: "rule.applied", detail: `${updated} entries` });
  });
  return { updated };
}
