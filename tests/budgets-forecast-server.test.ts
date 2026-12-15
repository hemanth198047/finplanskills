import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
let S: any;
beforeAll(async () => {
  S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), b: await import("@/server/bills"),
    bu: await import("@/server/budgets"), f: await import("@/server/forecast"), ctx: await import("@/server/context"), db: await import("@/server/db"), dates: await import("@/domain/dates") };
});

let n = 0;
function family() {
  n++;
  const d = S.db.db(); const uid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `f${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
function addAdult(ctx: any, role = "adult") {
  const d = S.db.db(); const uid = S.db.newId(); const mid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `q${++n}@example.com`, "Partner", "x", S.db.nowIso());
  d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, ctx.household.id, uid, "Partner", role, "#000", S.db.nowIso());
  return S.ctx.contextForUser({ id: uid, display_name: "Partner", email: "x" });
}
const cat = (ctx: any, name: string) => S.db.db().prepare("SELECT id FROM categories WHERE household_id=? AND name=?").get(ctx.household.id, name).id;
const TODAY = "2026-12-15";
const acct = (ctx: any, balance = 5_000_000, visibility = "shared_details", kind = "bank", name = "Main") =>
  S.a.createAccount(ctx, { name, kind, currency: "INR", openingBalanceMinor: balance, openingDate: "2026-01-01", visibility });
const spend = (ctx: any, account: string, amount: number, date: string, category: string | null, kind = "expense") =>
  S.t.createTransaction(ctx, { accountId: account, kind, amountMinor: amount, date, description: "x", categoryId: category, scope: "personal" });

describe("budgets", () => {
  it("tracks spending per category, nets refunds, and ignores transfers and other months", () => {
    const ctx = family(); const a = acct(ctx); const b2 = acct(ctx, 0, "shared_details", "bank", "Second");
    const groc = cat(ctx, "Groceries");
    S.bu.saveBudgets(ctx, [{ categoryId: groc, amountMinor: 1_000_000, rollover: false }], 80, TODAY);
    spend(ctx, a, 300_000, "2026-12-03", groc);
    spend(ctx, a, 600_000, "2026-12-10", groc);
    spend(ctx, a, 100_000, "2026-12-11", groc, "refund");
    spend(ctx, a, 900_000, "2026-11-20", groc); // other month
    S.t.createTransfer(ctx, { fromAccountId: a, toAccountId: b2, amountMinor: 500_000, date: "2026-12-05", notes: "" });
    const m = S.bu.budgetMonth(ctx, "2026-12", TODAY);
    expect(m.lines).toHaveLength(1);
    expect(m.lines[0]).toMatchObject({ spentMinor: 800_000, remainingMinor: 200_000, state: "near", name: "Groceries" });
    expect(m.lines[0].paceMinor).toBe(Math.round((800_000 / 15) * 31));
    expect(m.totals).toMatchObject({ budgetedMinor: 1_000_000, spentMinor: 800_000, near: 1, over: 0 });
  });

  it("lists spending that has no budget, and uncategorised spending", () => {
    const ctx = family(); const a = acct(ctx);
    S.bu.saveBudgets(ctx, [{ categoryId: cat(ctx, "Groceries"), amountMinor: 100_000, rollover: false }], 80, TODAY);
    spend(ctx, a, 250_000, "2026-12-02", cat(ctx, "Health"));
    spend(ctx, a, 40_000, "2026-12-03", null);
    const m = S.bu.budgetMonth(ctx, "2026-12", TODAY);
    expect(m.unbudgeted.map((u: any) => [u.name, u.minor])).toEqual([["Health", 250_000]]);
    expect(m.uncategorisedMinor).toBe(40_000);
  });

  it("rolls unspent money over from the month the budget began", () => {
    const ctx = family(); const a = acct(ctx); const g = cat(ctx, "Groceries");
    S.bu.saveBudgets(ctx, [{ categoryId: g, amountMinor: 1_000_000, rollover: true }], 80, "2026-10-05"); // began in October
    spend(ctx, a, 400_000, "2026-10-10", g); spend(ctx, a, 1_000_000, "2026-11-10", g); spend(ctx, a, 200_000, "2026-09-10", g);
    const line = S.bu.budgetMonth(ctx, "2026-12", TODAY).lines[0];
    expect(line.carriedInMinor).toBe(600_000); // Oct leaves 600k, Nov spends exactly its 600k+1000k-1000k => 600k stays; September is before the start
    expect(line.availableMinor).toBe(1_600_000);
  });

  it("only counts spending the viewer is allowed to see", () => {
    const owner = family(); const partner = addAdult(owner); const g = cat(owner, "Groceries");
    const shared = acct(owner, 0, "shared_details", "bank", "Shared"); const priv = acct(owner, 0, "private", "bank", "Private");
    S.bu.saveBudgets(owner, [{ categoryId: g, amountMinor: 1_000_000, rollover: false }], 80, TODAY);
    spend(owner, shared, 100_000, "2026-12-02", g); spend(owner, priv, 500_000, "2026-12-03", g);
    expect(S.bu.budgetMonth(owner, "2026-12", TODAY).lines[0].spentMinor).toBe(600_000);
    expect(S.bu.budgetMonth(partner, "2026-12", TODAY).lines[0].spentMinor).toBe(100_000);
  });

  it("validates, restricts to adults, supports removal and keeps households apart", () => {
    const ctx = family(); const other = family(); const g = cat(ctx, "Groceries");
    expect(() => S.bu.saveBudgets(ctx, [{ categoryId: g, amountMinor: 0, rollover: false }], 80, TODAY)).toThrow(/greater than zero/);
    expect(() => S.bu.saveBudgets(ctx, [{ categoryId: cat(ctx, "Salary"), amountMinor: 1000, rollover: false }], 80, TODAY)).toThrow(/not income/);
    expect(() => S.bu.saveBudgets(ctx, [{ categoryId: g, amountMinor: 1000, rollover: false }], 20, TODAY)).toThrow(/between 50% and 99%/);
    expect(() => S.bu.saveBudgets(ctx, [{ categoryId: cat(other, "Groceries"), amountMinor: 1000, rollover: false }], 80, TODAY)).toThrow(/from your list/);
    expect(() => S.bu.saveBudgets({ ...ctx, role: "teen" }, [{ categoryId: g, amountMinor: 1000, rollover: false }], 80, TODAY)).toThrow(/adults/);
    S.bu.saveBudgets(ctx, [{ categoryId: g, amountMinor: 1000, rollover: false }], 80, TODAY);
    S.bu.saveBudgets(ctx, [{ categoryId: g, amountMinor: 2000, rollover: true }], 90, TODAY); // update, not duplicate
    expect(S.bu.listBudgetSettings(ctx)).toEqual([{ category_id: g, amount_minor: 2000, rollover: 1, warn_percent: 90 }]);
    expect(S.bu.budgetMonth(other, "2026-12", TODAY).lines).toHaveLength(0);
    S.bu.saveBudgets(ctx, [{ categoryId: g, amountMinor: null, rollover: false }], 80, TODAY);
    expect(S.bu.listBudgetSettings(ctx)).toHaveLength(0);
  });

  it("suggests a typical monthly amount from the last three full months", () => {
    const ctx = family(); const a = acct(ctx); const g = cat(ctx, "Groceries");
    spend(ctx, a, 300_000, "2026-09-10", g); spend(ctx, a, 600_000, "2026-10-10", g); spend(ctx, a, 900_000, "2026-11-10", g); spend(ctx, a, 5_000_000, "2026-12-01", g);
    expect(S.bu.recentAverages(ctx, TODAY).get(g)).toBe(600_000);
  });
});

describe("forecast", () => {
  function setup(opts: { balance?: number } = {}) {
    const ctx = family(); const a = acct(ctx, opts.balance ?? 3_000_000);
    return { ctx, a };
  }
  it("starts from visible liquid balances only, in the household currency", () => {
    const ctx = family(); const partner = addAdult(ctx);
    acct(ctx, 3_000_000, "shared_details", "bank", "Shared"); acct(ctx, 2_000_000, "private", "deposit", "Private savings"); acct(ctx, -500_000, "shared_details", "card", "Card");
    expect(S.f.buildForecast(ctx, {}, TODAY).startBalanceMinor).toBe(5_000_000);
    expect(S.f.buildForecast(partner, {}, TODAY).startBalanceMinor).toBe(3_000_000);
  });

  it("puts unsettled bills and income on their dates, skips settled ones, and leaves out card-paid bills", () => {
    const { ctx, a } = setup();
    const card = acct(ctx, 0, "shared_details", "card", "Card");
    const mk = (over: any) => S.b.createBill(ctx, { name: "X", kind: "bill", amountMinor: 100_000, estimate: false, accountId: null, categoryId: null, frequency: "monthly", startDate: "2026-12-20", endDate: null, remindDays: 3, visibility: "household", direction: "out", notes: null, ...over });
    mk({ name: "Rent", amountMinor: 1_000_000 }); mk({ name: "Salary", amountMinor: 4_000_000, direction: "in", startDate: "2027-01-01", estimate: false });
    mk({ name: "Card bill", accountId: card }); const paid = mk({ name: "Paid already", startDate: "2026-12-16" });
    S.b.settle(ctx, paid, "2026-12-16", { type: "mark_paid", date: "2026-12-16", amountMinor: 100_000 });
    const f = S.f.buildForecast(ctx, { days: 30, dailyOverrideMinor: 0 }, TODAY);
    expect(f.events.map((e: any) => [e.label, e.date, e.amountMinor])).toEqual(expect.arrayContaining([["Rent", "2026-12-20", -1_000_000], ["Salary", "2027-01-01", 4_000_000]]));
    expect(f.events.some((e: any) => e.label === "Paid already" && e.date === "2026-12-16")).toBe(false);
    expect(f.leftOut.map((l: any) => l.label)).toEqual(["Card bill"]);
    expect(f.hasIncome).toBe(true);
    expect(f.expected.points.find((p: any) => p.date === "2026-12-20").balanceMinor).toBe(3_000_000 - 1_000_000);
    expect(f.expected.endMinor).toBe(3_000_000 - 1_000_000 + 4_000_000 - 1_000_000 * 0); // January rent is on the 20th, beyond day 30
  });

  it("infers everyday spending from history but leaves out payments already linked to bills", () => {
    const { ctx, a } = setup();
    // 30 days of history: 3,000,000 of everyday spending, plus a 900,000 rent payment that is linked to a bill
    for (let i = 0; i < 30; i++) spend(ctx, a, 100_000, S.dates.addDays(TODAY, -i), null);
    const rentTx = spend(ctx, a, 900_000, S.dates.addDays(TODAY, -5), null);
    const bill = S.b.createBill(ctx, { name: "Rent", kind: "rent", amountMinor: 900_000, estimate: false, accountId: a, categoryId: null, frequency: "monthly", startDate: S.dates.addDays(TODAY, -5), endDate: null, remindDays: 3, visibility: "household", direction: "out", notes: null });
    S.b.settle(ctx, bill, S.dates.addDays(TODAY, -5), { type: "link", transactionId: rentTx });
    const f = S.f.buildForecast(ctx, {}, TODAY);
    expect(f.daily).toMatchObject({ source: "history", windowDays: 30, spentMinor: 3_000_000, linkedMinor: 900_000, minor: 100_000 });
    expect(S.f.buildForecast(ctx, { dailyOverrideMinor: 40_000 }, TODAY).daily).toMatchObject({ source: "override", minor: 40_000 });
  });

  it("does not guess everyday spending from too little history", () => {
    const { ctx, a } = setup(); spend(ctx, a, 100_000, "2026-12-14", null);
    expect(S.f.buildForecast(ctx, {}, TODAY).daily).toMatchObject({ source: "too_little_history", minor: 0 });
  });

  it("explains a shortfall in terms of the bills and income involved", () => {
    const { ctx } = setup({ balance: 1_200_000 });
    S.b.createBill(ctx, { name: "Rent", kind: "rent", amountMinor: 1_000_000, estimate: false, accountId: null, categoryId: null, frequency: "once", startDate: "2026-12-20", endDate: null, remindDays: 3, visibility: "household", direction: "out", notes: null });
    S.b.createBill(ctx, { name: "Salary", kind: "other", amountMinor: 5_000_000, estimate: false, accountId: null, categoryId: null, frequency: "once", startDate: "2027-01-05", endDate: null, remindDays: 3, visibility: "household", direction: "in", notes: null });
    const f = S.f.buildForecast(ctx, { days: 30, dailyOverrideMinor: 50_000 }, TODAY);
    expect(f.shortfallExpected).toMatchObject({ date: "2026-12-20", kind: "zero", billsMinor: 1_000_000, incomeMinor: 0 });
    expect(f.shortfallExpected.nextIncomeAfter).toMatchObject({ label: "Salary", date: "2027-01-05" });
    expect(f.shortfallCautious.date <= f.shortfallExpected.date).toBe(true);
  });

  it("reports no shortfall when the money lasts, and rejects odd horizons gracefully", () => {
    const { ctx } = setup({ balance: 9_000_000 });
    const f = S.f.buildForecast(ctx, { days: 7 as any, dailyOverrideMinor: 10_000 }, TODAY);
    expect(f.days).toBe(30);
    expect(f.shortfallExpected).toBeNull();
  });

  it("flags simulated data", () => {
    const { ctx, a } = setup();
    S.db.db().prepare("UPDATE accounts SET simulated=1 WHERE id=?").run(a);
    expect(S.f.buildForecast(ctx, {}, TODAY).includesSimulated).toBe(true);
  });
});
