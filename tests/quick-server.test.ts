import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
let S: any;
beforeAll(async () => {
  S = { h: await import("@/server/households"), a: await import("@/server/accounts"), q: await import("@/server/quick"), ctx: await import("@/server/context"), db: await import("@/server/db") };
});
let n = 0;
function family() {
  n++; const d = S.db.db(); const uid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `q${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
function addMember(ctx: any, role = "adult") {
  const d = S.db.db(); const uid = S.db.newId(), mid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `r${++n}@example.com`, "Partner", "x", S.db.nowIso());
  d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, ctx.household.id, uid, "Partner", role, "#000", S.db.nowIso());
  return S.ctx.contextForUser({ id: uid, display_name: "Partner", email: "x" });
}
const TODAY = "2026-12-15";
const acct = (ctx: any, visibility = "shared_details", name = "Main") => S.a.createAccount(ctx, { name, kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-01-01", visibility });
const ref = () => crypto.randomUUID();
const entry = (accountId: string, over: Record<string, unknown> = {}) => ({ ref: ref(), accountId, kind: "expense", amount: "250", date: "2026-12-14", description: "Auto fare", categoryId: null, ...over });
const balance = (ctx: any, id: string) => S.a.getAccount(ctx, id, "totals").balance_minor;

describe("quick add sync", () => {
  it("saves entries as normal transactions", () => {
    const ctx = family(), a = acct(ctx);
    const r = S.q.syncQuickEntries(ctx, [entry(a), entry(a, { kind: "income", amount: "1,000", description: "Cash gift" })], TODAY);
    expect(r.map((x: any) => x.ok)).toEqual([true, true]);
    expect(balance(ctx, a)).toBe(-25_000 + 100_000);
  });
  it("syncing the same entry twice never duplicates it", () => {
    const ctx = family(), a = acct(ctx), e = entry(a);
    const first = S.q.syncQuickEntries(ctx, [e], TODAY)[0], second = S.q.syncQuickEntries(ctx, [e], TODAY)[0];
    expect(first).toMatchObject({ ok: true, duplicate: false }); expect(second).toMatchObject({ ok: true, duplicate: true, id: first.id });
    expect(balance(ctx, a)).toBe(-25_000);
  });
  it("reports each problem per entry and still saves the good ones", () => {
    const ctx = family(), a = acct(ctx);
    const r = S.q.syncQuickEntries(ctx, [entry(a, { amount: "abc" }), entry(a, { amount: "0" }), entry(a, { date: "2999-01-01" }), entry(a, { kind: "transfer" }), entry(a, { ref: "nope" }), entry(a, { description: "x".repeat(201) }), entry(a)], TODAY);
    expect(r.map((x: any) => x.ok)).toEqual([false, false, false, false, false, false, true]);
    expect(r[0].error).toMatch(/amount/i); expect(r[2].error).toMatch(/date/i); expect(r[4].error).toMatch(/reference/);
    expect(balance(ctx, a)).toBe(-25_000);
  });
  it("only accounts you can edit; other households and hidden accounts look 'not available'", () => {
    const owner = family(), partner = addMember(owner), kid = addMember(owner, "child");
    const shared = acct(owner), priv = acct(owner, "private", "Secret");
    expect(S.q.quickContext(partner).accounts).toEqual([]); // seeing details is not the same as being allowed to add
    expect(S.q.syncQuickEntries(partner, [entry(shared)], TODAY)[0].ok).toBe(false);
    S.a.updateAccountSharing(owner, shared, "shared_details", [{ memberId: partner.memberId, level: "edit" }]);
    expect(S.q.quickContext(partner).accounts.map((a: any) => a.name)).toEqual(["Main"]);
    expect(S.q.syncQuickEntries(partner, [entry(shared)], TODAY)[0].ok).toBe(true);
    expect(S.q.syncQuickEntries(partner, [entry(priv)], TODAY)[0]).toMatchObject({ ok: false, error: expect.stringMatching(/no longer available/) });
    const other = family();
    expect(S.q.syncQuickEntries(other, [entry(shared)], TODAY)[0].ok).toBe(false);
    expect(S.q.quickContext(kid).accounts.length).toBeLessThanOrEqual(1);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM transactions WHERE account_id=?").get(priv).c).toBe(0);
  });
  it("context never lists other people's private accounts, and refuses oversized batches", () => {
    const owner = family(), partner = addMember(owner); acct(owner, "private", "Hidden");
    expect(JSON.stringify(S.q.quickContext(partner))).not.toContain("Hidden");
    expect(() => S.q.syncQuickEntries(owner, Array.from({ length: 51 }, () => entry("x")), TODAY)).toThrow(/at most 50/);
    expect(S.q.syncQuickEntries(owner, [], TODAY)).toEqual([]); expect(S.q.syncQuickEntries(owner, "nonsense", TODAY)).toEqual([]);
  });
  it("is not fooled by malformed entries", () => {
    const ctx = family();
    const r = S.q.syncQuickEntries(ctx, [null, 5, {}, { ref: ref() }, { ref: ref(), kind: "expense" }], TODAY);
    expect(r.every((x: any) => x.ok === false)).toBe(true);
  });
});
