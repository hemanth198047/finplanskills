import type { DB } from "@/server/db";
import { newId, nowIso } from "@/server/db";
import type { ProviderTxn } from "./types.ts";

export interface ApplyInput {
  householdId: string; connectionId: string; memberId: string; since: string;
  /** provider account id -> local account id, with currency and sharing scope */
  accounts: Map<string, { accountId: string; currency: string; scope: "shared" | "personal" }>;
  records: ProviderTxn[];
}
export interface ApplyResult { added: number; updated: number; removed: number; skipped: number }

/**
 * Applies provider records to local transactions.
 * - Idempotent: running the same records twice changes nothing the second time.
 * - A posted record that replaces a pending one updates that row in place, so categories and notes survive.
 * - Provider-owned fields (amount, date, pending, original text) are refreshed. What the person edited (description, category, notes) is kept.
 * - Pending rows the provider no longer reports are removed.
 */
export function applyRecords(d: DB, i: ApplyInput): ApplyResult {
  const r: ApplyResult = { added: 0, updated: 0, removed: 0, skipped: 0 };
  const find = d.prepare("SELECT id, amount_minor, date, pending, description, description_original FROM transactions WHERE account_id=? AND external_id=?");
  const upd = d.prepare("UPDATE transactions SET external_id=?, amount_minor=?, date=?, pending=?, description=?, description_original=?, kind=?, updated_at=? WHERE id=?");
  const ins = d.prepare(
    `INSERT INTO transactions(id,household_id,account_id,payer_member_id,kind,amount_minor,currency,date,description,description_original,scope,source,verification,external_id,pending,connection_id,created_by,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,'imported','confirmed',?,?,?,?,?,?)`,
  );
  const seen = new Set<string>();
  const now = nowIso();
  for (const t of i.records) {
    const acct = i.accounts.get(t.accountExternalId);
    if (!acct) { r.skipped++; continue; }
    seen.add(`${acct.accountId}|${t.externalId}`);
    const kind = t.amountMinor >= 0 ? "income" : "expense";
    const desc = t.description.slice(0, 200);
    let row = find.get(acct.accountId, t.externalId) as any;
    let renamed = false;
    if (!row && t.replacesExternalId) { row = find.get(acct.accountId, t.replacesExternalId); renamed = !!row; }
    if (!row) {
      ins.run(newId(), i.householdId, acct.accountId, i.memberId, kind, t.amountMinor, acct.currency, t.date, desc, desc, acct.scope, t.externalId, t.pending ? 1 : 0, i.connectionId, i.memberId, now, now);
      r.added++;
      continue;
    }
    const unedited = row.description === row.description_original; // the person has not renamed it
    const changed = renamed || row.amount_minor !== t.amountMinor || row.date !== t.date || !!row.pending !== t.pending || row.description_original !== desc;
    if (changed) {
      upd.run(t.externalId, t.amountMinor, t.date, t.pending ? 1 : 0, unedited ? desc : row.description, desc, kind, now, row.id);
      r.updated++;
    }
    if (renamed) seen.add(`${acct.accountId}|${t.externalId}`);
  }
  // Pending rows in the fetched window that the provider no longer reports (neither pending nor replaced).
  const pend = d.prepare("SELECT id, account_id, external_id FROM transactions WHERE connection_id=? AND pending=1 AND date>=?").all(i.connectionId, i.since) as { id: string; account_id: string; external_id: string }[];
  const del = d.prepare("DELETE FROM transactions WHERE id=?");
  for (const p of pend) if (!seen.has(`${p.account_id}|${p.external_id}`)) { del.run(p.id); r.removed++; }
  return r;
}
