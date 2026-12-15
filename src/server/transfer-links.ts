import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { listAccounts } from "./accounts.ts";
import { pairTransfers, type TransferPair } from "@/domain/duplicates";
import { addDays, todayIn } from "@/domain/dates";
import { atLeast } from "@/domain/visibility";
import type { Ctx } from "./context.ts";

export class TransferLinkError extends Error {}
const WINDOW_DAYS = 120;
export interface PairView extends TransferPair { key: string; outAccount: string; intoAccount: string; amountMinor: number }
const keyOf = (a: string, b: string) => `xfer:${a}:${b}`;

interface Row { id: string; account_id: string; amount_minor: number; date: string; currency: string; description: string; kind: string; transfer_group_id: string | null }

/** Unlinked entries in accounts this person can edit, from the last few months. Only accounts they can edit are used, because linking changes both sides. */
function candidates(ctx: Ctx, today: string): { rows: Row[]; names: Map<string, string> } {
  const accts = listAccounts(ctx).filter((a) => atLeast(a.level, "edit") && !a.redacted && !a.simulated);
  if (accts.length < 2) return { rows: [], names: new Map() };
  const ph = accts.map(() => "?").join(",");
  const rows = db().prepare(
    `SELECT id,account_id,amount_minor,date,currency,description,kind,transfer_group_id FROM transactions
     WHERE household_id=? AND account_id IN (${ph}) AND transfer_group_id IS NULL AND kind IN ('income','expense','refund','lend','borrow','repay') AND date>=? AND amount_minor<>0`,
  ).all(ctx.household.id, ...accts.map((a) => a.id), addDays(today, -WINDOW_DAYS)) as unknown as Row[];
  return { rows, names: new Map(accts.map((a) => [a.id, a.name])) };
}

export function suggestTransferLinks(ctx: Ctx, today = todayIn(ctx.household.time_zone)) {
  const { rows, names } = candidates(ctx, today);
  const { pairs, ambiguous } = pairTransfers(rows);
  const dismissed = new Set((db().prepare("SELECT key FROM suggestion_dismissals WHERE member_id=? AND key LIKE 'xfer:%'").all(ctx.memberId) as { key: string }[]).map((r) => r.key));
  const views: PairView[] = pairs.map((p) => ({ ...p, key: keyOf(p.out.id, p.into.id), outAccount: names.get(p.out.account_id) ?? "", intoAccount: names.get(p.into.account_id) ?? "", amountMinor: -p.out.amount_minor }))
    .filter((v) => !dismissed.has(v.key));
  return { pairs: views, ambiguous, dismissed: dismissed.size };
}

/** Joins two entries as one own-account transfer. Everything is checked again on the server, so a stale or tampered form cannot link the wrong rows. */
export function linkTransfer(ctx: Ctx, outId: string, intoId: string, today = todayIn(ctx.household.time_zone)) {
  const { rows } = candidates(ctx, today);
  const o = rows.find((r) => r.id === outId), i = rows.find((r) => r.id === intoId);
  if (!o || !i) throw new TransferLinkError("One of these entries has changed or is not available to you any more. Reload the page.");
  const ok = pairTransfers([o, i]).pairs.length === 1 && o.amount_minor < 0 && i.amount_minor > 0;
  if (!ok) throw new TransferLinkError("These two entries no longer match as a transfer.");
  const g = newId(), now = nowIso(), d = db();
  tx(d, () => {
    const up = d.prepare("UPDATE transactions SET kind='transfer', transfer_group_id=?, updated_at=? WHERE id=? AND transfer_group_id IS NULL");
    up.run(g, now, o.id); up.run(g, now, i.id);
    d.prepare("DELETE FROM suggestion_dismissals WHERE key=?").run(keyOf(o.id, i.id));
    audit({ householdId: ctx.household.id, userId: ctx.userId, action: "transfer.linked", targetType: "transfer", targetId: g });
  });
  return g;
}

/** "These are not a transfer": hide this pair for this person. */
export function dismissPair(ctx: Ctx, outId: string, intoId: string) {
  const n = (db().prepare("SELECT COUNT(*) c FROM transactions WHERE household_id=? AND id IN (?,?)").get(ctx.household.id, outId, intoId) as { c: number }).c;
  if (n !== 2) throw new TransferLinkError("Those entries were not found.");
  db().prepare("INSERT OR IGNORE INTO suggestion_dismissals(member_id,key,created_at) VALUES (?,?,?)").run(ctx.memberId, keyOf(outId, intoId), nowIso());
}

/** Turns a linked transfer back into two ordinary entries (income and expense by sign). Both accounts must be editable by this person. */
export function unlinkTransfer(ctx: Ctx, anyLegId: string) {
  const leg = db().prepare("SELECT transfer_group_id g, source FROM transactions WHERE id=? AND household_id=?").get(anyLegId, ctx.household.id) as { g: string | null; source: string } | undefined;
  if (!leg?.g) throw new TransferLinkError("That is not part of a transfer.");
  const legs = db().prepare("SELECT id, account_id FROM transactions WHERE transfer_group_id=?").all(leg.g) as { id: string; account_id: string }[];
  const editable = new Set(listAccounts(ctx).filter((a) => atLeast(a.level, "edit") && !a.redacted).map((a) => a.id));
  if (legs.length !== 2 || legs.some((l) => !editable.has(l.account_id))) throw new TransferLinkError("You can only unlink a transfer when you can edit both accounts.");
  tx(db(), () => {
    db().prepare("UPDATE transactions SET kind=CASE WHEN amount_minor>0 THEN 'income' ELSE 'expense' END, transfer_group_id=NULL, updated_at=? WHERE transfer_group_id=?").run(nowIso(), leg.g);
    audit({ householdId: ctx.household.id, userId: ctx.userId, action: "transfer.unlinked", targetType: "transfer", targetId: String(leg.g) });
  });
}
