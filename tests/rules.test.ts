import { describe, it, expect, beforeAll } from "vitest";
import { matches, firstMatch, normalize, suggestPattern } from "@/domain/rules";

process.env.DATABASE_PATH = ":memory:";
const R = (over: any = {}) => ({ id: "r", matchType: "contains", pattern: "swiggy", categoryId: "c1", direction: "any", priority: 100, ...over });

describe("rule matching (pure)", () => {
  it("contains, starts_with, equals, ignoring case and punctuation", () => {
    const t = { description: "UPI/DR/4012/SWIGGY-Order #55", amountMinor: -30000 };
    expect(matches(R(), t)).toBe(true);
    expect(matches(R({ matchType: "starts_with", pattern: "upi dr" }), t)).toBe(true);
    expect(matches(R({ matchType: "starts_with", pattern: "swiggy" }), t)).toBe(false);
    expect(matches(R({ matchType: "equals", pattern: "upi dr 4012 swiggy order 55" }), t)).toBe(true);
    expect(matches(R({ pattern: "zomato" }), t)).toBe(false);
  });
  it("direction limits money in or out; empty text never matches", () => {
    expect(matches(R({ direction: "in" }), { description: "swiggy refund", amountMinor: 500 })).toBe(true);
    expect(matches(R({ direction: "in" }), { description: "swiggy", amountMinor: -500 })).toBe(false);
    expect(matches(R({ direction: "out" }), { description: "swiggy", amountMinor: 500 })).toBe(false);
    expect(matches(R(), { description: "", amountMinor: -1 })).toBe(false);
  });
  it("first rule by priority wins", () => {
    const rules = [R({ id: "a", pattern: "swiggy", categoryId: "food", priority: 50 }), R({ id: "b", pattern: "swiggy instamart", categoryId: "groceries", priority: 10 })];
    expect(firstMatch(rules, { description: "SWIGGY INSTAMART", amountMinor: -1 })!.categoryId).toBe("groceries");
    expect(firstMatch(rules, { description: "nothing", amountMinor: -1 })).toBeNull();
  });
  it("normalize and pattern suggestions skip banking jargon and numbers", () => {
    expect(normalize("  UPI//Swiggy--Order ")).toBe("upi swiggy order");
    expect(suggestPattern("UPI/DR/401234567890/SWIGGY/okicici")).toBe("swiggy");
    expect(suggestPattern("POS 4455 FICTIONAL GROCER")).toBe("fictional");
    expect(suggestPattern("NEFT/ACME LTD/SALARY")).toBe("acme");
    expect(suggestPattern("123456 / 9988")).toBeNull();
  });
});

let S: any, n = 0;
beforeAll(async () => { S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), r: await import("@/server/rules"), i: await import("@/server/imports"), q: await import("@/server/quick"), ctx: await import("@/server/context"), db: await import("@/server/db") }; });
function family() {
  n++; const uid = S.db.newId();
  S.db.db().prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `r${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
const cat = (ctx: any, name: string) => S.t.listCategories(ctx).find((c: any) => c.name === name) ?? S.t.listCategories(ctx)[0];
const acct = (ctx: any, vis = "shared_details") => S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-01-01", visibility: vis });
const add = (ctx: any, a: string, desc: string, amt = 100, kind = "expense", categoryId: string | null = null) => S.t.createTransaction(ctx, { accountId: a, kind, amountMinor: amt, date: "2026-12-10", description: desc, categoryId, scope: "personal" });
const catOf = (ctx: any, id: string) => S.db.db().prepare("SELECT category_id c FROM transactions WHERE id=?").get(id).c;

describe("rules service", () => {
  it("files new entries, but never overrides a chosen category", () => {
    const ctx = family(), a = acct(ctx), food = cat(ctx, S.t.listCategories(ctx)[0].name), other = S.t.listCategories(ctx)[1];
    S.r.createRule(ctx, { matchType: "contains", pattern: "Swiggy", categoryId: food.id, direction: "any" });
    expect(catOf(ctx, add(ctx, a, "UPI/SWIGGY/123"))).toBe(food.id);
    expect(catOf(ctx, add(ctx, a, "UPI/SWIGGY/124", 100, "expense", other.id))).toBe(other.id);
    expect(catOf(ctx, add(ctx, a, "Auto fare"))).toBeNull();
    expect(S.r.listRules(ctx)[0].hits).toBe(1);
  });
  it("applies to existing entries after a preview, only uncategorised ones, and counts them", () => {
    const ctx = family(), a = acct(ctx), [c1, c2] = S.t.listCategories(ctx);
    const x = add(ctx, a, "Big Bazaar 1"), y = add(ctx, a, "Big Bazaar 2"), z = add(ctx, a, "Big Bazaar 3", 100, "expense", c2.id);
    const pv = S.r.previewRule(ctx, { matchType: "contains", pattern: "big bazaar", direction: "any" });
    expect(pv.count).toBe(2); expect(S.r.listRules(ctx)).toHaveLength(0); expect(catOf(ctx, x)).toBeNull(); // preview changes nothing
    S.r.createRule(ctx, { matchType: "contains", pattern: "big bazaar", categoryId: c1.id, direction: "any" });
    expect(S.r.applyRulesToExisting(ctx)).toEqual({ updated: 2 });
    expect([catOf(ctx, x), catOf(ctx, y), catOf(ctx, z)]).toEqual([c1.id, c1.id, c2.id]);
    expect(S.r.applyRulesToExisting(ctx)).toEqual({ updated: 0 });
  });
  it("applies on statement import and quick add when no category was chosen", async () => {
    const ctx = family(), a = acct(ctx), c1 = S.t.listCategories(ctx)[0];
    S.r.createRule(ctx, { matchType: "contains", pattern: "grocer", categoryId: c1.id, direction: "out" });
    const csv = "Txn Date,Description,Debit,Credit,Balance\n01/12/2026,POS FICTIONAL GROCER,450.00,,99550.00\n02/12/2026,Tea stall,20.00,,99530.00\n";
    const id = await S.i.stageImport(ctx, a, "s.csv", new TextEncoder().encode(csv)); const r = S.i.getReview(ctx, id);
    S.i.commitImport(ctx, id, { include: new Set(r.rows.map((x: any) => x.index)), categories: new Map(), updateBalance: false });
    const rows = S.t.listTransactions(ctx, { accountId: a });
    expect(rows.find((t: any) => /GROCER/.test(t.description)).category_id).toBe(c1.id); expect(rows.find((t: any) => /Tea/.test(t.description)).category_id).toBeNull();
    const q = S.q.syncQuickEntries(ctx, [{ ref: crypto.randomUUID(), accountId: a, kind: "expense", amount: "99", date: "2026-12-14", description: "Local Grocer" }], "2026-12-15");
    expect(q[0].ok).toBe(true); expect(S.t.listTransactions(ctx, { q: "Local Grocer" })[0].category_id).toBe(c1.id);
  });
  it("respects permissions: only adults manage rules; rules are per household; accounts you cannot edit are untouched", () => {
    const owner = family(), c1 = S.t.listCategories(owner)[0], other = family();
    const id = S.r.createRule(owner, { matchType: "contains", pattern: "netflix", categoryId: c1.id, direction: "any" });
    expect(S.r.listRules(other)).toHaveLength(0);
    expect(() => S.r.createRule(owner, { matchType: "contains", pattern: "netflix", categoryId: S.t.listCategories(other)[0].id, direction: "any" })).toThrow(/your categories/);
    expect(() => S.r.createRule({ ...owner, role: "child" }, { matchType: "contains", pattern: "abc", categoryId: c1.id, direction: "any" })).toThrow(/adults/);
    S.r.deleteRule(other, id); expect(S.r.listRules(owner)).toHaveLength(1); // another household cannot delete it
    expect(() => S.r.createRule(owner, { matchType: "contains", pattern: "NETFLIX", categoryId: c1.id, direction: "any" })).toThrow(/already/);
    expect(() => S.r.createRule(owner, { matchType: "contains", pattern: "x", categoryId: c1.id, direction: "any" })).toThrow(/2 and 80/);
    const a = acct(owner, "private"), e = add(owner, a, "Netflix");
    expect(catOf(owner, e)).toBe(c1.id); expect(S.r.applyRulesToExisting(owner).updated).toBe(0); // already filed when it was created
  });
  it("transfers and refunds are never auto-filed", () => {
    const ctx = family(), a = acct(ctx), b = acct(ctx), c1 = S.t.listCategories(ctx)[0];
    S.r.createRule(ctx, { matchType: "contains", pattern: "transfer", categoryId: c1.id, direction: "any" });
    S.t.createTransfer(ctx, { fromAccountId: a, toAccountId: b, amountMinor: 100, date: "2026-12-10" });
    expect(S.r.applyRulesToExisting(ctx).updated).toBe(0);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM transactions WHERE category_id IS NOT NULL AND kind='transfer'").get().c).toBe(0);
  });
});
