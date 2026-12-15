import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
let S: any;
beforeAll(async () => {
  S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), g: await import("@/server/goals"), dt: await import("@/server/debts"), b: await import("@/server/bills"),
    data: await import("@/server/data"), r: await import("@/server/restore"), ctx: await import("@/server/context"), db: await import("@/server/db"), nw: await import("@/server/networth") };
});
let n = 0;
function family(role?: string) {
  n++; const d = S.db.db(); const uid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `r${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
function populate(ctx: any) {
  const a = S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 500_000, openingDate: "2026-01-01", visibility: "shared_details" });
  const b = S.a.createAccount(ctx, { name: "Card", kind: "card", currency: "INR", openingBalanceMinor: -20_000, openingDate: "2026-01-01", visibility: "shared_details" });
  const cat = S.t.listCategories(ctx)[0];
  S.t.createTransaction(ctx, { accountId: a, kind: "expense", amountMinor: 25_000, date: "2026-03-01", description: "Groceries", categoryId: cat.id, scope: "shared" });
  S.t.createTransaction(ctx, { accountId: a, kind: "income", amountMinor: 90_000, date: "2026-03-02", description: "Pay", categoryId: null, scope: "personal" });
  S.t.createTransfer(ctx, { fromAccountId: a, toAccountId: b, amountMinor: 10_000, date: "2026-03-05" });
  S.g.createGoal(ctx, { name: "Trip", kind: "goal", targetMinor: 100_000, targetDate: "2027-06-01", repeat: "none", targetMonths: null, essentialsOverrideMinor: null, accountId: null, visibility: "household", notes: null, startingMinor: 30_000 });
  S.dt.createDebt(ctx, { name: "Car loan", kind: "car_loan", lender: "Bank", balanceMinor: 400_000, rateBp: 950, paymentMinor: 12_000, dueDay: 5, accountId: null, visibility: "household", notes: null });
  S.b.createBill(ctx, { name: "Rent", kind: "rent", amountMinor: 20_000, estimate: false, accountId: null, categoryId: null, frequency: "monthly", startDate: "2026-04-01", endDate: null, remindDays: 3, visibility: "household", notes: null, direction: "out" });
  return { a, b };
}
const totals = (ctx: any) => S.a.listAccounts(ctx).map((x: any) => [x.name, x.balance_minor]).sort();

describe("restore from backup", () => {
  it("round trips balances, entries, goals, loans, bills and transfers", () => {
    const src = family(); populate(src);
    const file = JSON.stringify(S.data.exportData(src));
    const dst = family();
    const preview = S.r.previewRestore(dst, file);
    expect(preview.counts).toMatchObject({ accounts: 2, transactions: 4, goals: 1, debts: 1, bills: 1 });
    expect(S.a.listAccounts(dst)).toEqual([]); // preview changes nothing
    S.r.restoreBackup(dst, file);
    expect(totals(dst)).toEqual(totals(src));
    expect(S.t.listTransactions(dst, {}).length).toBe(4);
    const tr = S.t.listTransactions(dst, {}).filter((t: any) => t.kind === "transfer");
    expect(tr.length).toBe(2); expect(tr[0].transfer_group_id).toBeTruthy(); expect(tr[0].transfer_group_id).toBe(tr[1].transfer_group_id);
    expect(S.g.listGoals(dst, {})[0].saved_minor).toBe(30_000);
    expect(S.dt.listDebts(dst)[0]).toMatchObject({ balance_minor: 400_000, rate_bp: 950 });
    expect(S.b.listBills(dst).length).toBe(1);
    // everything starts private to the restorer
    expect(S.db.db().prepare("SELECT DISTINCT visibility v FROM accounts WHERE household_id=?").all(dst.household.id)).toEqual([{ v: "private" }]);
  });
  it("only restores into an empty household, never mixing or doubling", () => {
    const src = family(); populate(src);
    const file = JSON.stringify(S.data.exportData(src));
    expect(() => S.r.restoreBackup(src, file)).toThrow(/empty household/);
    const dst = family(); S.r.restoreBackup(dst, file);
    expect(() => S.r.restoreBackup(dst, file)).toThrow(/empty household/);
    expect(S.a.listAccounts(dst).length).toBe(2);
  });
  it("rejects bad files with plain messages and changes nothing", () => {
    const dst = family();
    for (const bad of ["not json", "{}", JSON.stringify({ format: "other" }), JSON.stringify({ format: "hearth-export", version: 1, household: {}, accounts: [], transactions: [] })])
      expect(() => S.r.restoreBackup(dst, bad)).toThrow(S.r.RestoreError);
    const src = family(); populate(src);
    const f = S.data.exportData(src); f.transactions[0].date = "2026-13-45";
    expect(() => S.r.restoreBackup(dst, JSON.stringify(f))).toThrow(/Nothing was restored/);
    const g = S.data.exportData(src); g.transactions[0].currency = "USD";
    expect(() => S.r.restoreBackup(dst, JSON.stringify(g))).toThrow(/currency/);
    expect(S.a.listAccounts(dst)).toEqual([]);
  });
  it("a failure part-way rolls everything back", () => {
    const src = family(); populate(src);
    const f = S.data.exportData(src);
    f.goals.push({ ...f.goals[0], kind: "emergency", contributions: [] }, { ...f.goals[0], kind: "emergency", contributions: [] }); // second active emergency fund violates the unique index
    const dst = family();
    expect(() => S.r.restoreBackup(dst, JSON.stringify(f))).toThrow();
    expect(S.a.listAccounts(dst)).toEqual([]); expect(S.g.listGoals(dst, {})).toEqual([]);
  });
  it("leaves out sample accounts, and children cannot restore", () => {
    const src = family(); populate(src);
    const f = S.data.exportData(src); f.accounts[0].simulated = true;
    const dst = family(); const plan = S.r.restoreBackup(dst, JSON.stringify(f));
    expect(plan.counts.accounts).toBe(1); expect(plan.skipped.join(" ")).toMatch(/sample/);
    const kidCtx = { ...family(), role: "child" };
    expect(() => S.r.previewRestore(kidCtx, JSON.stringify(S.data.exportData(src)))).toThrow(/adult/);
  });
  it("never reads credentials from a file", () => {
    const src = family(); populate(src);
    const f = S.data.exportData(src); f.you.password = "x"; f.sessionToken = "abc";
    const dst = family(); S.r.restoreBackup(dst, JSON.stringify(f));
    expect(JSON.stringify(S.data.exportData(dst))).not.toMatch(/sessionToken|password/);
  });
});
