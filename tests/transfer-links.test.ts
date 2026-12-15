import { describe, it, expect, beforeAll } from "vitest";
import { pairTransfers } from "@/domain/duplicates";

process.env.DATABASE_PATH = ":memory:";
const c = (id: string, account_id: string, amount_minor: number, date: string, currency = "INR") => ({ id, account_id, amount_minor, date, currency, description: "" });

describe("pairTransfers (pure)", () => {
  it("pairs opposite amounts on different accounts within 3 days", () => {
    const r = pairTransfers([c("o", "A", -5000, "2026-03-01"), c("i", "B", 5000, "2026-03-03")]);
    expect(r.pairs).toHaveLength(1); expect(r.pairs[0]).toMatchObject({ daysApart: 2 });
  });
  it("ignores same account, other currency, too far apart, and same sign", () => {
    expect(pairTransfers([c("o", "A", -5000, "2026-03-01"), c("i", "A", 5000, "2026-03-01")]).pairs).toHaveLength(0);
    expect(pairTransfers([c("o", "A", -5000, "2026-03-01"), c("i", "B", 5000, "2026-03-01", "USD")]).pairs).toHaveLength(0);
    expect(pairTransfers([c("o", "A", -5000, "2026-03-01"), c("i", "B", 5000, "2026-03-10")]).pairs).toHaveLength(0);
    expect(pairTransfers([c("o", "A", -5000, "2026-03-01"), c("i", "B", -5000, "2026-03-01")]).pairs).toHaveLength(0);
  });
  it("never guesses between several possible matches", () => {
    const r = pairTransfers([c("o", "A", -5000, "2026-03-01"), c("i1", "B", 5000, "2026-03-01"), c("i2", "C", 5000, "2026-03-02")]);
    expect(r.pairs).toHaveLength(0); expect(r.ambiguous).toBe(1);
    const r2 = pairTransfers([c("o1", "A", -5000, "2026-03-01"), c("o2", "C", -5000, "2026-03-02"), c("i", "B", 5000, "2026-03-01")]);
    expect(r2.pairs).toHaveLength(0); expect(r2.ambiguous).toBeGreaterThan(0);
  });
});

let S: any, n = 0;
beforeAll(async () => { S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), l: await import("@/server/transfer-links"), ctx: await import("@/server/context"), db: await import("@/server/db"), dash: await import("@/server/dashboard") }; });
function family() {
  n++; const uid = S.db.newId();
  S.db.db().prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `t${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
const TODAY = "2026-12-15";
const acct = (ctx: any, name: string, vis = "shared_details") => S.a.createAccount(ctx, { name, kind: "bank", currency: "INR", openingBalanceMinor: 100_000, openingDate: "2026-01-01", visibility: vis });
const tx = (ctx: any, a: string, kind: string, amt: number, date: string) => S.t.createTransaction(ctx, { accountId: a, kind, amountMinor: amt, date, description: "x", categoryId: null, scope: "personal" });
const bal = (ctx: any) => S.a.listAccounts(ctx).map((x: any) => x.balance_minor);

describe("linking transfers", () => {
  it("suggests, links, keeps balances, and undoes", () => {
    const ctx = family(), a = acct(ctx, "A"), b = acct(ctx, "B");
    const o = tx(ctx, a, "expense", 5000, "2026-12-10"), i = tx(ctx, b, "income", 5000, "2026-12-11");
    const before = bal(ctx);
    const s = S.l.suggestTransferLinks(ctx, TODAY); expect(s.pairs).toHaveLength(1);
    S.l.linkTransfer(ctx, o, i, TODAY);
    expect(bal(ctx)).toEqual(before); // linking never changes money
    expect(S.l.suggestTransferLinks(ctx, TODAY).pairs).toHaveLength(0);
    const rows = S.t.listTransactions(ctx, {}); expect(rows.every((r: any) => r.kind === "transfer" && r.transfer_group_id)).toBe(true);
    S.l.unlinkTransfer(ctx, o);
    expect(S.t.listTransactions(ctx, {}).map((r: any) => r.kind).sort()).toEqual(["expense", "income"]);
    expect(bal(ctx)).toEqual(before);
  });
  it("re-checks on the server: bad pairs, stale ids and double linking are refused", () => {
    const ctx = family(), a = acct(ctx, "A"), b = acct(ctx, "B");
    const o = tx(ctx, a, "expense", 5000, "2026-12-10"), wrong = tx(ctx, b, "income", 7000, "2026-12-10"), i = tx(ctx, b, "income", 5000, "2026-12-10");
    expect(() => S.l.linkTransfer(ctx, o, wrong, TODAY)).toThrow(/no longer match/);
    expect(() => S.l.linkTransfer(ctx, i, o, TODAY)).toThrow(); // wrong order
    S.l.linkTransfer(ctx, o, i, TODAY);
    expect(() => S.l.linkTransfer(ctx, o, i, TODAY)).toThrow(/changed/);
  });
  it("only uses accounts you can edit; never reveals or touches others' private accounts", () => {
    const owner = family(), a = acct(owner, "A", "private"), b = acct(owner, "B", "private");
    tx(owner, a, "expense", 5000, "2026-12-10"); const i = tx(owner, b, "income", 5000, "2026-12-10");
    const d = S.db.db(), uid = S.db.newId(), mid = S.db.newId();
    d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, "p@example.com", "P", "x", S.db.nowIso());
    d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, owner.household.id, uid, "P", "adult", "#000", S.db.nowIso());
    const partner = S.ctx.contextForUser({ id: uid, display_name: "P", email: "x" });
    expect(S.l.suggestTransferLinks(partner, TODAY).pairs).toEqual([]);
    expect(() => S.l.linkTransfer(partner, i, i, TODAY)).toThrow();
    expect(S.l.suggestTransferLinks(owner, TODAY).pairs).toHaveLength(1);
  });
  it("dismissal hides a pair for that person only, and ambiguous pairs are never offered", () => {
    const ctx = family(), a = acct(ctx, "A"), b = acct(ctx, "B"), c2 = acct(ctx, "C");
    const o = tx(ctx, a, "expense", 900, "2026-12-10"), i = tx(ctx, b, "income", 900, "2026-12-10");
    S.l.dismissPair(ctx, o, i); expect(S.l.suggestTransferLinks(ctx, TODAY).pairs).toHaveLength(0);
    tx(ctx, c2, "income", 900, "2026-12-11");
    expect(S.l.suggestTransferLinks(ctx, TODAY).ambiguous).toBe(1);
  });
  it("unlink refuses when the other side is not editable", () => {
    const ctx = family(); expect(() => S.l.unlinkTransfer(ctx, "nope")).toThrow(/not part/);
  });
});
