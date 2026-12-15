import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { redact } from "./redact.ts";
import { defaultVisibility } from "./households.ts";
import { NotFoundError, ForbiddenError } from "./accounts.ts";
import { canManageHousehold, type Ctx } from "./context.ts";
import { getAdapter } from "@/integrations/registry";
import { encrypt, decrypt, vaultReady } from "@/integrations/vault";
import { applyRecords } from "@/integrations/sync";
import { addDays, todayIn } from "@/domain/dates";

export class ConnectionError extends Error {}
const HISTORY_DAYS = 90;

export interface ConnectionRow {
  id: string; household_id: string; created_by: string; provider: string; institution_id: string; institution_name: string; simulated: number;
  status: "active" | "expired" | "revoked"; token_enc: string | null; duration_days: number; created_at: string; expires_at: string;
  last_synced_at: string | null; last_error: string | null; revoked_at: string | null;
}

/** The exact words the person agrees to. Stored with the consent so the record shows what they saw. */
export function consentStatement(i: { institution: string; simulated: boolean; durationDays: number; dataTypes: string[]; visibleTo: string }): string {
  const lines = [
    i.simulated ? "This is a practice connection. Everything it shows is made up. It talks to no real bank." : `You are letting this app read data from ${i.institution}.`,
    `Data shared: ${i.dataTypes.join(", ")}. Read only. This app cannot move money or make payments.`,
    `For how long: ${i.durationDays} days. After that it stops by itself unless you agree again.`,
    `Who in your household can see the accounts: ${i.visibleTo}.`,
    "You never enter a bank password, PIN or one-time code in this app. You can stop sharing at any time, and choose whether to keep or delete what was imported.",
  ];
  return lines.join("\n");
}

export function visibleToText(style: string) {
  const v = defaultVisibility(style);
  return v === "private" ? "only you, until you choose to share them" : v === "totals_only" ? "others see totals only, until you change it" : "everyone in your household";
}

function mustManage(ctx: Ctx) {
  if (!canManageHousehold(ctx.role)) throw new ForbiddenError("Only adults in the household can connect a bank.");
}

function row(ctx: Ctx, id: string): ConnectionRow {
  const r = db().prepare("SELECT * FROM connections WHERE id=? AND household_id=? AND created_by=?").get(id, ctx.household.id, ctx.memberId) as ConnectionRow | undefined;
  if (!r) throw new NotFoundError("That connection");
  return r;
}

const today = (ctx: Ctx) => todayIn(ctx.household.time_zone);

export interface GrantInput { providerId: string; institutionId: string; durationDays: number; acknowledged: boolean }
export async function grantConsent(ctx: Ctx, i: GrantInput): Promise<string> {
  mustManage(ctx);
  const adapter = getAdapter(i.providerId);
  if (!adapter) throw new ConnectionError("That provider is not available.");
  const cap = adapter.capabilities();
  if (!cap.institutions.some((x) => x.id === i.institutionId)) throw new ConnectionError("Choose one of the listed institutions.");
  if (!Number.isInteger(i.durationDays) || i.durationDays < 1 || i.durationDays > cap.maxDurationDays) throw new ConnectionError(`Choose a duration of up to ${cap.maxDurationDays} days.`);
  if (!i.acknowledged) throw new ConnectionError("Tick the box to confirm you have read and agree.");
  if (!vaultReady()) throw new ConnectionError("Bank connections are switched off until the server has an encryption key (TOKEN_ENCRYPTION_KEY).");

  const t = today(ctx);
  const inst = cap.institutions.find((x) => x.id === i.institutionId)!;
  const { token, accounts } = await adapter.connect({ institutionId: i.institutionId, durationDays: i.durationDays, today: t });

  const d = db();
  const id = newId(), now = nowIso();
  const expires = new Date(Date.now() + i.durationDays * 86400000).toISOString();
  const statement = consentStatement({ institution: inst.name, simulated: adapter.simulated, durationDays: i.durationDays, dataTypes: cap.dataTypes, visibleTo: visibleToText(ctx.household.sharing_style) });
  const vis = defaultVisibility(ctx.household.sharing_style);
  tx(d, () => {
    d.prepare("INSERT INTO connections(id,household_id,created_by,provider,institution_id,institution_name,simulated,status,token_enc,duration_days,created_at,expires_at) VALUES (?,?,?,?,?,?,?,'active',?,?,?,?)")
      .run(id, ctx.household.id, ctx.memberId, adapter.id, inst.id, inst.name, adapter.simulated ? 1 : 0, encrypt(token, id), i.durationDays, now, expires);
    d.prepare("INSERT INTO consents(id,connection_id,household_id,member_id,data_types,statement_text,granted_at,expires_at) VALUES (?,?,?,?,?,?,?,?)")
      .run(newId(), id, ctx.household.id, ctx.memberId, JSON.stringify(cap.dataTypes), statement, now, expires);
    for (const a of accounts) {
      const accId = newId();
      // Opening balance is set after the first sync so the balance matches what the provider reports.
      d.prepare(`INSERT INTO accounts(id,household_id,owner_member_id,name,kind,currency,opening_balance_minor,opening_date,visibility,source,connection_id,balance_confirmed_at,created_at,simulated)
                 VALUES (?,?,?,?,?,?,?,?,?,'imported',?,NULL,?,?)`)
        .run(accId, ctx.household.id, ctx.memberId, a.name, a.kind, a.currency, 0, addDays(t, -HISTORY_DAYS), vis, id, now, adapter.simulated ? 1 : 0);
      d.prepare("INSERT INTO connection_accounts(connection_id,external_id,account_id,provider_name) VALUES (?,?,?,?)").run(id, a.externalId, accId, a.name);
    }
    audit({ householdId: ctx.household.id, userId: ctx.userId, action: "connection.consent_granted", targetType: "connection", targetId: id, detail: `${adapter.id}, ${i.durationDays} days${adapter.simulated ? ", simulated" : ""}` });
  });
  await syncConnection(ctx, id, "first");
  return id;
}

export async function syncConnection(ctx: Ctx, id: string, trigger: "first" | "manual") {
  const c = row(ctx, id);
  const d = db();
  if (c.status === "revoked") throw new ConnectionError("This connection was stopped. Connect again to get new data.");
  if (new Date(c.expires_at).getTime() < Date.now()) {
    d.prepare("UPDATE connections SET status='expired' WHERE id=?").run(id);
    audit({ householdId: ctx.household.id, userId: ctx.userId, action: "connection.expired", targetType: "connection", targetId: id });
    throw new ConnectionError("Your agreement to share data has ended. Connect again if you want to keep syncing.");
  }
  const adapter = getAdapter(c.provider);
  if (!adapter || !c.token_enc) throw new ConnectionError("This connection cannot sync right now.");
  const runId = newId();
  d.prepare("INSERT INTO sync_runs(id,connection_id,trigger,started_at) VALUES (?,?,?,?)").run(runId, id, trigger, nowIso());
  try {
    const token = decrypt(c.token_enc, id);
    const t = today(ctx);
    const since = addDays(t, -HISTORY_DAYS);
    const [provAccounts, records] = await Promise.all([adapter.listAccounts(token, t), adapter.fetchTransactions(token, since, t)]);
    const links = d.prepare(
      "SELECT ca.external_id, ca.account_id, a.currency, a.visibility FROM connection_accounts ca JOIN accounts a ON a.id=ca.account_id WHERE ca.connection_id=?",
    ).all(id) as { external_id: string; account_id: string; currency: string; visibility: string }[];
    const map = new Map(links.map((l) => [l.external_id, { accountId: l.account_id, currency: l.currency, scope: (l.visibility === "shared_details" ? "shared" : "personal") as "shared" | "personal" }]));
    const res = tx(d, () => {
      const r = applyRecords(d, { householdId: ctx.household.id, connectionId: id, memberId: ctx.memberId, since, accounts: map, records });
      for (const pa of provAccounts) {
        const l = links.find((x) => x.external_id === pa.externalId);
        if (!l) continue;
        d.prepare("UPDATE connection_accounts SET provider_balance_minor=?, provider_balance_as_of=? WHERE connection_id=? AND external_id=?").run(pa.balanceMinor, pa.balanceAsOf, id, pa.externalId);
        if (trigger === "first" || !c.last_synced_at) {
          // Make the account balance match what the provider reports right now.
          const sum = (d.prepare("SELECT COALESCE(SUM(amount_minor),0) s FROM transactions WHERE account_id=?").get(l.account_id) as { s: number }).s;
          d.prepare("UPDATE accounts SET opening_balance_minor=? WHERE id=?").run(pa.balanceMinor - sum, l.account_id);
        }
      }
      d.prepare("UPDATE connections SET last_synced_at=?, last_error=NULL WHERE id=?").run(nowIso(), id);
      d.prepare("UPDATE sync_runs SET status='ok', finished_at=?, added=?, updated=?, removed=? WHERE id=?").run(nowIso(), r.added, r.updated, r.removed, runId);
      return r;
    });
    audit({ householdId: ctx.household.id, userId: ctx.userId, action: "connection.synced", targetType: "connection", targetId: id, detail: `${res.added} added, ${res.updated} updated, ${res.removed} removed` });
    return res;
  } catch (e) {
    const msg = redact(e);
    d.prepare("UPDATE sync_runs SET status='error', finished_at=?, error=? WHERE id=?").run(nowIso(), msg, runId);
    d.prepare("UPDATE connections SET last_error=? WHERE id=?").run(msg, id);
    audit({ householdId: ctx.household.id, userId: ctx.userId, action: "connection.sync_failed", targetType: "connection", targetId: id });
    throw new ConnectionError("The data could not be refreshed. Your existing data is unchanged. Try again later.");
  }
}

/** Stops sharing. `deleteData` also removes everything this connection imported. */
export async function revokeConnection(ctx: Ctx, id: string, opts: { deleteData: boolean }) {
  const c = row(ctx, id);
  const d = db();
  if (c.status !== "revoked" && c.token_enc) {
    const adapter = getAdapter(c.provider);
    try { if (adapter) await adapter.revoke(decrypt(c.token_enc, id)); } catch { /* the local stop below still happens */ }
  }
  const now = nowIso();
  let removedTx = 0, removedAccounts = 0;
  tx(d, () => {
    d.prepare("UPDATE connections SET status='revoked', token_enc=NULL, revoked_at=? WHERE id=?").run(now, id);
    d.prepare("UPDATE consents SET revoked_at=? WHERE connection_id=? AND revoked_at IS NULL").run(now, id);
    const accts = d.prepare("SELECT account_id FROM connection_accounts WHERE connection_id=? AND account_id IS NOT NULL").all(id) as { account_id: string }[];
    if (opts.deleteData) {
      removedTx = (d.prepare("DELETE FROM transactions WHERE connection_id=?").run(id) as { changes: number }).changes;
      for (const a of accts) {
        const left = (d.prepare("SELECT COUNT(*) n FROM transactions WHERE account_id=?").get(a.account_id) as { n: number }).n;
        if (left === 0) { d.prepare("DELETE FROM accounts WHERE id=?").run(a.account_id); removedAccounts++; }
      }
    }
    d.prepare("UPDATE accounts SET connection_id=NULL WHERE connection_id=?").run(id); // anything kept becomes a normal, hand-tracked account
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: opts.deleteData ? "connection.revoked_and_data_deleted" : "connection.revoked", targetType: "connection", targetId: id, detail: opts.deleteData ? `${removedTx} transactions, ${removedAccounts} accounts removed` : undefined });
  return { removedTx, removedAccounts };
}

export function listConnections(ctx: Ctx) {
  return db().prepare("SELECT id, provider, institution_name, simulated, status, created_at, expires_at, last_synced_at, last_error FROM connections WHERE household_id=? AND created_by=? ORDER BY created_at DESC")
    .all(ctx.household.id, ctx.memberId) as Omit<ConnectionRow, "household_id" | "created_by" | "token_enc" | "institution_id" | "duration_days" | "revoked_at">[];
}

export function getConnection(ctx: Ctx, id: string) {
  const c = row(ctx, id);
  const d = db();
  const { token_enc: _t, ...safe } = c; // the encrypted token never leaves this file
  const accounts = d.prepare(
    `SELECT ca.provider_name, ca.provider_balance_minor, ca.provider_balance_as_of, a.id account_id, a.currency, a.opening_balance_minor + COALESCE((SELECT SUM(amount_minor) FROM transactions t WHERE t.account_id=a.id),0) local_balance
     FROM connection_accounts ca LEFT JOIN accounts a ON a.id=ca.account_id WHERE ca.connection_id=?`,
  ).all(id) as { provider_name: string; provider_balance_minor: number | null; provider_balance_as_of: string | null; account_id: string | null; currency: string | null; local_balance: number | null }[];
  const runs = d.prepare("SELECT trigger, started_at, status, added, updated, removed FROM sync_runs WHERE connection_id=? ORDER BY started_at DESC LIMIT 8").all(id) as { trigger: string; started_at: string; status: string; added: number; updated: number; removed: number }[];
  const consent = d.prepare("SELECT statement_text, granted_at, expires_at, revoked_at FROM consents WHERE connection_id=? ORDER BY granted_at DESC LIMIT 1").get(id) as { statement_text: string; granted_at: string; expires_at: string; revoked_at: string | null };
  return { ...safe, accounts, runs, consent };
}
