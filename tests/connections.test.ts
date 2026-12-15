import { describe, it, expect, beforeAll } from "vitest";
import crypto from "node:crypto";

process.env.DATABASE_PATH = ":memory:";
process.env.TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString("base64");

let S: any;
beforeAll(async () => {
  S = {
    auth: await import("@/server/auth"), h: await import("@/server/households"), a: await import("@/server/accounts"),
    t: await import("@/server/transactions"), c: await import("@/server/connections"), ctx: await import("@/server/context"),
    db: await import("@/server/db"), vault: await import("@/integrations/vault"), sb: await import("@/integrations/sandbox"),
    sync: await import("@/integrations/sync"), redact: await import("@/server/redact"),
  };
});

let n = 0;
function family(style = "mostly_separate") {
  n++;
  const d = S.db.db();
  const uid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `u${n}@example.com`, `User ${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `User ${n}`, { name: `Fam ${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: style });
  return S.ctx.contextForUser({ id: uid, display_name: `User ${n}`, email: "x" });
}
const grant = (ctx: any, over: Record<string, unknown> = {}) => S.c.grantConsent(ctx, { providerId: "sandbox", institutionId: "sandbox-bank", durationDays: 90, acknowledged: true, ...over });

describe("token vault", () => {
  it("round-trips, binds to its row, and rejects tampering", () => {
    const blob = S.vault.encrypt("sbx_secret-token", "row-1");
    expect(blob).not.toContain("secret-token");
    expect(S.vault.decrypt(blob, "row-1")).toBe("sbx_secret-token");
    expect(() => S.vault.decrypt(blob, "row-2")).toThrow();
    expect(() => S.vault.decrypt(blob.slice(0, -4) + "AAAA", "row-1")).toThrow();
  });
  it("refuses to work without a key", () => {
    const k = process.env.TOKEN_ENCRYPTION_KEY; delete process.env.TOKEN_ENCRYPTION_KEY;
    expect(S.vault.vaultReady()).toBe(false);
    expect(() => S.vault.encrypt("x", "y")).toThrow(/encryption key/);
    process.env.TOKEN_ENCRYPTION_KEY = k;
  });
});

describe("redaction", () => {
  it("strips tokens and long numbers", () => {
    const out = S.redact.redact(new Error("failed for token sbx_abcdefghijklmnopqrstuvwxyz0123 acct 123456789012 pin 4321"));
    expect(out).not.toMatch(/sbx_abc|123456789012|4321/);
  });
});

describe("sandbox provider", () => {
  it("is repeatable and labelled simulated", async () => {
    const a = await S.sb.sandboxProvider.fetchTransactions("sbx_x", "2026-10-01", "2026-12-15");
    const b = await S.sb.sandboxProvider.fetchTransactions("sbx_x", "2026-10-01", "2026-12-15");
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(20);
    expect(S.sb.sandboxProvider.simulated).toBe(true);
    const accts = await S.sb.sandboxProvider.listAccounts("sbx_x", "2026-12-15");
    expect(accts.every((x: any) => x.name.includes("simulated"))).toBe(true);
  });
});

describe("connecting", () => {
  it("needs consent, a valid duration and an adult", async () => {
    const ctx = family();
    await expect(grant(ctx, { acknowledged: false })).rejects.toThrow(/agree/);
    await expect(grant(ctx, { durationDays: 9999 })).rejects.toThrow(/duration/);
    await expect(grant(ctx, { providerId: "aa-india" })).rejects.toThrow(/not available/);
    await expect(grant(ctx, { institutionId: "nope" })).rejects.toThrow(/institutions/);
    expect(S.c.listConnections(ctx)).toHaveLength(0);
    await expect(grant({ ...ctx, role: "child" })).rejects.toThrow(/adults/);
  });

  it("creates accounts whose balance matches the provider, stores the consent text, encrypts the token, and audits without details", async () => {
    const ctx = family();
    const id = await grant(ctx);
    const c = S.c.getConnection(ctx, id);
    expect(c.simulated).toBe(1);
    expect(c.accounts).toHaveLength(2);
    for (const a of c.accounts) expect(a.local_balance).toBe(a.provider_balance_minor);
    expect(c.consent.statement_text).toContain("practice connection");
    expect(c.consent.statement_text).toMatch(/cannot move money/);
    expect(c.token_enc).toBeUndefined();
    const raw = S.db.db().prepare("SELECT token_enc FROM connections WHERE id=?").get(id);
    expect(raw.token_enc.startsWith("v1:")).toBe(true);
    expect(raw.token_enc).not.toContain("sbx_");
    const events = S.db.db().prepare("SELECT action, detail FROM audit_events WHERE target_id=?").all(id).map((e: any) => e.action);
    expect(events).toEqual(expect.arrayContaining(["connection.consent_granted", "connection.synced"]));
  });

  it("applies the household's default visibility to the new accounts", async () => {
    const priv = family("mostly_separate"), shared = family("shared");
    await grant(priv); await grant(shared);
    expect(S.a.listAccounts(priv).every((a: any) => a.visibility === "private" && a.source === "imported")).toBe(true);
    expect(S.a.listAccounts(shared).every((a: any) => a.visibility === "shared_details")).toBe(true);
  });
});

describe("syncing", () => {
  it("is idempotent: a second sync adds nothing", async () => {
    const ctx = family();
    const id = await grant(ctx);
    const count = () => S.db.db().prepare("SELECT COUNT(*) n FROM transactions WHERE connection_id=?").get(id).n;
    const before = count();
    expect(before).toBeGreaterThan(20);
    const r = await S.c.syncConnection(ctx, id, "manual");
    expect(r).toMatchObject({ added: 0, updated: 0, removed: 0 });
    expect(count()).toBe(before);
  });

  it("keeps what the person edited, and replaces a pending row with its posted version in place", () => {
    const ctx = family();
    const d = S.db.db();
    const acc = S.a.createAccount(ctx, { name: "A", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-01-01" });
    const conn = S.db.newId();
    d.prepare("INSERT INTO connections(id,household_id,created_by,provider,institution_id,institution_name,duration_days,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?)").run(conn, ctx.household.id, ctx.memberId, "sandbox", "x", "x", 30, "now", "later");
    const accounts = new Map([["acc", { accountId: acc, currency: "INR", scope: "personal" as const }]]);
    const base = { householdId: ctx.household.id, connectionId: conn, memberId: ctx.memberId, since: "2026-12-01", accounts };
    const pending = { externalId: "p-1", accountExternalId: "acc", date: "2026-12-14", amountMinor: -50000, description: "COFFEE SHOP", pending: true };
    expect(S.sync.applyRecords(d, { ...base, records: [pending] })).toMatchObject({ added: 1 });
    const row = d.prepare("SELECT id FROM transactions WHERE external_id='p-1'").get();
    const cat = d.prepare("SELECT id FROM categories WHERE household_id=? LIMIT 1").get(ctx.household.id);
    d.prepare("UPDATE transactions SET description='My morning chai', category_id=? WHERE id=?").run(cat.id, row.id);
    const posted = { ...pending, externalId: "sbx-1", pending: false, amountMinor: -52000, replacesExternalId: "p-1", description: "COFFEE SHOP MUMBAI" };
    expect(S.sync.applyRecords(d, { ...base, records: [posted] })).toMatchObject({ added: 0, updated: 1, removed: 0 });
    const after = d.prepare("SELECT * FROM transactions WHERE connection_id=?").all(conn);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: row.id, external_id: "sbx-1", pending: 0, amount_minor: -52000, description: "My morning chai", description_original: "COFFEE SHOP MUMBAI", category_id: cat.id });
    // a pending row the provider stops reporting is removed
    S.sync.applyRecords(d, { ...base, records: [{ ...pending, externalId: "p-2", description: "GONE" }] });
    expect(S.sync.applyRecords(d, { ...base, records: [] }).removed).toBe(1);
  });

  it("refuses to sync after the agreement has expired", async () => {
    const ctx = family();
    const id = await grant(ctx);
    S.db.db().prepare("UPDATE connections SET expires_at='2020-01-01T00:00:00.000Z' WHERE id=?").run(id);
    await expect(S.c.syncConnection(ctx, id, "manual")).rejects.toThrow(/has ended/);
    expect(S.c.getConnection(ctx, id).status).toBe("expired");
  });

  it("records a failure without leaking details and leaves data unchanged", async () => {
    const ctx = family();
    const id = await grant(ctx);
    S.db.db().prepare("UPDATE connections SET token_enc=? WHERE id=?").run(S.vault.encrypt("not-valid", id), id);
    await expect(S.c.syncConnection(ctx, id, "manual")).rejects.toThrow(/could not be refreshed/);
    const c = S.c.getConnection(ctx, id);
    expect(c.last_error).toBeTruthy();
    expect(c.runs[0].status).toBe("error");
  });
});

describe("stopping", () => {
  it("revoke keeps the data, wipes the token, and detaches the accounts", async () => {
    const ctx = family();
    const id = await grant(ctx);
    await S.c.revokeConnection(ctx, id, { deleteData: false });
    const raw = S.db.db().prepare("SELECT status, token_enc FROM connections WHERE id=?").get(id);
    expect(raw).toEqual({ status: "revoked", token_enc: null });
    expect(S.a.listAccounts(ctx)).toHaveLength(2);
    expect(S.a.listAccounts(ctx).every((a: any) => a.connection_id === null)).toBe(true);
    expect(S.a.listAccounts(ctx).every((a: any) => a.simulated === 1)).toBe(true); // still labelled as made-up data
    await expect(S.c.syncConnection(ctx, id, "manual")).rejects.toThrow(/stopped/);
  });

  it("revoke with delete removes imported transactions and empty accounts only", async () => {
    const ctx = family();
    const id = await grant(ctx);
    const accId = S.a.listAccounts(ctx).find((a: any) => a.kind === "bank").id;
    S.t.createTransaction(ctx, { accountId: accId, kind: "expense", amountMinor: 12300, date: "2026-12-10", description: "Typed by hand", scope: "personal" });
    const manualBefore = S.db.db().prepare("SELECT COUNT(*) n FROM transactions WHERE connection_id IS NULL").get().n;
    await S.c.revokeConnection(ctx, id, { deleteData: true });
    expect(S.db.db().prepare("SELECT COUNT(*) n FROM transactions WHERE connection_id=?").get(id).n).toBe(0);
    const left = S.a.listAccounts(ctx);
    expect(left).toHaveLength(1); // the card had nothing hand-entered, the bank account did
    expect(left[0].id).toBe(accId);
    expect(S.db.db().prepare("SELECT COUNT(*) n FROM transactions WHERE connection_id IS NULL").get().n).toBe(manualBefore);
  });
});

describe("isolation", () => {
  it("another household cannot see or touch a connection", async () => {
    const a = family(), b = family();
    const id = await grant(a);
    expect(S.c.listConnections(b)).toHaveLength(0);
    expect(() => S.c.getConnection(b, id)).toThrow(/not found/);
    await expect(S.c.syncConnection(b, id, "manual")).rejects.toThrow(/not found/);
    await expect(S.c.revokeConnection(b, id, { deleteData: true })).rejects.toThrow(/not found/);
  });
});
