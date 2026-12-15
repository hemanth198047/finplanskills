import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
let S: any;
beforeAll(async () => {
  S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), g: await import("@/server/debts"), ctx: await import("@/server/context"), db: await import("@/server/db") };
});

let n = 0;
function family() {
  n++;
  const d = S.db.db(); const uid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `g${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
function addAdult(ctx: any, role = "adult") {
  const d = S.db.db(); const uid = S.db.newId(); const mid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `h${++n}@example.com`, "Partner", "x", S.db.nowIso());
  d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, ctx.household.id, uid, "Partner", role, "#000", S.db.nowIso());
  return S.ctx.contextForUser({ id: uid, display_name: "Partner", email: "x" });
}
const TODAY = "2026-12-15";
const debt = (over: Record<string, unknown> = {}) => ({ name: "Home loan", kind: "home_loan", lender: "ICICI", balanceMinor: 5_000_000, rateBp: 850, paymentMinor: 60_000, dueDay: 5, accountId: null, visibility: "household", notes: null, ...over });

describe("debts", () => {
  it("validates and restricts to adults", () => {
    const ctx = family();
    expect(() => S.g.createDebt(ctx, debt({ name: " " }), TODAY)).toThrow(/name/);
    expect(() => S.g.createDebt(ctx, debt({ rateBp: 10001 }), TODAY)).toThrow(/0% and 100%/);
    expect(() => S.g.createDebt(ctx, debt({ balanceMinor: -1 }), TODAY)).toThrow(/still owed/);
    expect(() => S.g.createDebt(ctx, debt({ dueDay: 32 }), TODAY)).toThrow(/1 and 31/);
    expect(() => S.g.createDebt({ ...ctx, role: "teen" }, debt(), TODAY)).toThrow(/adults/);
    expect(S.g.listDebts(ctx)).toHaveLength(0);
  });
  it("keeps a balance history and never rewrites it", () => {
    const ctx = family(); const id = S.g.createDebt(ctx, debt(), TODAY);
    S.g.updateBalance(ctx, id, 4_900_000, "2027-01-05");
    const h = S.g.balanceHistory(ctx, id);
    expect(h.map((x: any) => x.balance_minor)).toEqual([4_900_000, 5_000_000]);
    expect(S.g.getDebt(ctx, id)).toMatchObject({ balance_minor: 4_900_000, balance_as_of: "2027-01-05" });
    expect(() => S.g.updateBalance(ctx, id, -5)).toThrow(/still owed/);
  });
  it("editing the balance through the form also logs it", () => {
    const ctx = family(); const id = S.g.createDebt(ctx, debt(), TODAY);
    S.g.updateDebt(ctx, id, debt({ balanceMinor: 4_000_000, name: "Home loan (ICICI)" }));
    expect(S.g.balanceHistory(ctx, id)).toHaveLength(2);
    expect(S.g.getDebt(ctx, id).name).toBe("Home loan (ICICI)");
  });
  it("private debts are invisible to others; only the creator changes visibility", () => {
    const owner = family(); const partner = addAdult(owner); const kid = addAdult(owner, "child");
    const shared = S.g.createDebt(owner, debt(), TODAY);
    const mine = S.g.createDebt(owner, debt({ name: "Private loan", visibility: "private" }), TODAY);
    expect(S.g.listDebts(partner).map((d: any) => d.name)).toEqual(["Home loan"]);
    expect(() => S.g.getDebt(partner, mine)).toThrow(/not found/);
    S.g.updateBalance(partner, shared, 4_000_000, TODAY);
    expect(() => S.g.updateBalance(kid, shared, 1, TODAY)).toThrow(/permission/);
    expect(() => S.g.updateDebt(partner, shared, debt({ visibility: "private" }))).toThrow(/Only the person who added/);
    expect(() => S.g.deleteDebt(partner, mine)).toThrow(/not found/);
  });
  it("another household sees nothing", () => {
    const a = family(), b = family(); const id = S.g.createDebt(a, debt(), TODAY);
    expect(S.g.listDebts(b)).toHaveLength(0);
    expect(() => S.g.getDebt(b, id)).toThrow(/not found/);
    expect(() => S.g.updateBalance(b, id, 1)).toThrow(/not found/);
  });
  it("summary and plan use only what the viewer can see", () => {
    const owner = family(); const partner = addAdult(owner);
    S.g.createDebt(owner, debt({ balanceMinor: 1_000_000, paymentMinor: 100_000, rateBp: 1200 }), TODAY);
    S.g.createDebt(owner, debt({ name: "Hidden card", kind: "credit_card", balanceMinor: 900_000, paymentMinor: 50_000, rateBp: 3600, visibility: "private" }), TODAY);
    expect(S.g.debtSummary(owner, TODAY)).toMatchObject({ count: 2, totalMinor: 1_900_000, monthlyMinor: 150_000 });
    expect(S.g.debtSummary(partner, TODAY)).toMatchObject({ count: 1, totalMinor: 1_000_000 });
    expect(S.g.comparePlans(partner, 0).debts.map((d: any) => d.name)).toEqual(["Home loan"]);
  });
  it("flags stale balances and stuck payments", () => {
    const ctx = family(); S.g.createDebt(ctx, debt({ name: "Card", kind: "credit_card", balanceMinor: 1_000_000, rateBp: 4200, paymentMinor: 10_000 }), "2026-09-01");
    const s = S.g.debtSummary(ctx, TODAY); expect(s.stale).toBe(1); expect(s.stuck).toHaveLength(1);
  });
  it("compares strategies and saves interest with extra money", () => {
    const ctx = family();
    S.g.createDebt(ctx, debt({ name: "Card", kind: "credit_card", balanceMinor: 800_000, rateBp: 3600, paymentMinor: 40_000 }), TODAY);
    S.g.createDebt(ctx, debt({ name: "Car", kind: "car_loan", balanceMinor: 1_500_000, rateBp: 950, paymentMinor: 50_000 }), TODAY);
    const c = S.g.comparePlans(ctx, 30_000);
    expect(c.results.avalanche.months).toBeLessThan(c.results.minimum.months);
    expect(c.results.avalanche.order[0]).toBe(c.debts.find((d: any) => d.name === "Card").id);
    expect(c.savedInterestMinor).toBeGreaterThan(0);
    expect(() => S.g.comparePlans(ctx, -1)).toThrow(/zero or more/);
  });
  it("archived debts leave the plan; delete removes history", () => {
    const ctx = family(); const id = S.g.createDebt(ctx, debt(), TODAY);
    S.g.setArchived(ctx, id, true);
    expect(S.g.listDebts(ctx)).toHaveLength(0); expect(S.g.listDebts(ctx, { archived: true })).toHaveLength(1); expect(S.g.comparePlans(ctx, 0).debts).toHaveLength(0);
    S.g.deleteDebt(ctx, id);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM debt_balance_log WHERE debt_id=?").get(id).c).toBe(0);
  });
});
