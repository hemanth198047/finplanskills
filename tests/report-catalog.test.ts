import { describe, it, expect, beforeAll } from "vitest";
import { detectRecurring, monthlyEquivalent, weekdayOf, merchantKey, median } from "@/domain/report-calc";

process.env.DATABASE_PATH = ":memory:";

describe("report calculations (pure)", () => {
  it("monthly equivalents", () => {
    expect(monthlyEquivalent(1200, "monthly")).toBe(1200); expect(monthlyEquivalent(1200, "yearly")).toBe(100); expect(monthlyEquivalent(300, "quarterly")).toBe(100);
    expect(monthlyEquivalent(100, "weekly")).toBe(433); expect(monthlyEquivalent(100, "fortnightly")).toBe(217); expect(monthlyEquivalent(500, "once")).toBe(0);
  });
  it("weekday and median and merchant key", () => {
    expect(weekdayOf("2026-12-15")).toBe(2); // Tuesday
    expect(median([5, 1, 3])).toBe(3); expect(median([1, 2, 3, 4])).toBe(3); expect(median([])).toBe(0);
    expect(merchantKey("UPI/DR/4012345/NETFLIX/ybl")).toBe("netflix");
  });
  it("detects a monthly subscription and a weekly habit, and ignores one-offs and irregular spending", () => {
    const monthly = ["2026-07-05", "2026-08-05", "2026-09-04", "2026-10-05", "2026-11-05"].map((date) => ({ date, amountMinor: -49900, description: "UPI/NETFLIX/1234" }));
    const weekly = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"].map((date) => ({ date, amountMinor: -12000, description: "Milk Dairy" }));
    const irregular = ["2026-07-01", "2026-07-03", "2026-09-20", "2026-11-30"].map((date, i) => ({ date, amountMinor: -(1000 + i * 3000), description: "Random Shop" }));
    const two = [{ date: "2026-10-01", amountMinor: -500, description: "Gym" }, { date: "2026-11-01", amountMinor: -500, description: "Gym" }];
    const r = detectRecurring([...monthly, ...weekly, ...irregular, ...two]);
    expect(r.map((x) => [x.merchant, x.cadence])).toEqual([["netflix", "monthly"], ["milk", "weekly"]].sort((a, b) => 0) && expect.arrayContaining([["netflix", "monthly"], ["milk", "weekly"]]));
    expect(r.find((x) => x.merchant === "netflix")).toMatchObject({ typicalMinor: 49900, monthlyMinor: 49900, count: 5, nextExpected: "2026-12-05" });
    expect(r.find((x) => x.merchant === "milk")!.monthlyMinor).toBe(52000);
    expect(r.some((x) => x.merchant === "random" || x.merchant === "gym")).toBe(false);
  });
  it("salary in is tracked separately from spending", () => {
    const r = detectRecurring(["2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01"].map((date) => ({ date, amountMinor: 8000000, description: "NEFT/ACME/SALARY" })));
    expect(r[0]).toMatchObject({ direction: "in", cadence: "monthly" });
  });
});

let S: any, n = 0;
beforeAll(async () => { S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), c: await import("@/server/report-catalog"), b: await import("@/server/bills"), g: await import("@/server/goals"), d: await import("@/server/debts"), ctx: await import("@/server/context"), db: await import("@/server/db"), dates: await import("@/domain/dates") }; });
function family() {
  n++; const uid = S.db.newId();
  S.db.db().prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `c${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
const TODAY = "2026-12-15";
const params = (over: any = {}) => ({ period: S.dates.periodFor("year", TODAY), today: TODAY, ...over });
function populate(ctx: any, vis = "shared_details", name = "Main") {
  const a = S.a.createAccount(ctx, { name, kind: "bank", currency: "INR", openingBalanceMinor: 1_000_000, openingDate: "2026-01-01", visibility: vis });
  const [c1] = S.t.listCategories(ctx);
  for (const m of ["07", "08", "09", "10", "11", "12"]) S.t.createTransaction(ctx, { accountId: a, kind: "expense", amountMinor: 49900, date: `2026-${m}-05`, description: "UPI/NETFLIX/1", categoryId: c1.id, scope: "shared" });
  S.t.createTransaction(ctx, { accountId: a, kind: "income", amountMinor: 8_000_000, date: "2026-11-01", description: "NEFT/ACME/SALARY", categoryId: null, scope: "personal" });
  S.t.createTransaction(ctx, { accountId: a, kind: "expense", amountMinor: 7000, date: "2026-11-09", description: "Mystery shop", categoryId: null, scope: "personal" });
  S.g.createGoal(ctx, { name: "Trip", kind: "goal", targetMinor: 100_000, targetDate: "2027-06-01", repeat: "none", targetMonths: null, essentialsOverrideMinor: null, accountId: null, visibility: "household", notes: null, startingMinor: 20_000 });
  S.d.createDebt(ctx, { name: "Car loan", kind: "car_loan", lender: "Bank", balanceMinor: 400_000, rateBp: 1200, paymentMinor: 12_000, dueDay: 5, accountId: null, visibility: "household", notes: null });
  S.b.createBill(ctx, { name: "Rent", kind: "rent", amountMinor: 20_000, estimate: false, accountId: null, categoryId: null, frequency: "monthly", startDate: "2026-12-20", endDate: null, remindDays: 3, visibility: "household", notes: null, direction: "out" });
  return a;
}

describe("report catalogue", () => {
  it("has 18 or more reports and every one runs on empty and populated households", () => {
    expect(S.c.REPORTS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(S.c.REPORTS.map((r: any) => r.id)).size).toBe(S.c.REPORTS.length);
    const empty = family(), full = family(); populate(full);
    for (const r of S.c.REPORTS) {
      const e = S.c.runReport(empty, r.id, params()), f = S.c.runReport(full, r.id, params());
      expect(e.title).toBe(r.title); expect(f.tables.length).toBeGreaterThan(0);
      expect(() => S.c.reportToCsv(f)).not.toThrow();
    }
  });
  it("figures are right: spending by category, uncategorised, bills cost, debts interest", () => {
    const ctx = family(); populate(ctx);
    const cat = S.c.runReport(ctx, "spending-by-category", params());
    expect(cat.figures[0].value).toBe(6 * 49900 + 7000);
    expect(cat.tables[0].rows.find((r: any) => r.cat === "No category yet").amount).toBe(7000);
    const un = S.c.runReport(ctx, "uncategorised", params()); expect(un.figures[0].value).toBe(2); // the salary and the mystery shop
    expect(S.c.runReport(ctx, "bills-subscriptions", params()).figures[0].value).toBe(20_000);
    expect(S.c.runReport(ctx, "bills-subscriptions", params()).figures[1].value).toBe(240_000);
    expect(S.c.runReport(ctx, "debts", params()).tables[0].rows[0].int).toBe(4000); // 400000 * 12% / 12
    const inc = S.c.runReport(ctx, "income-statement", params()); expect(inc.figures[0].value).toBe(8_000_000);
    const subs = S.c.runReport(ctx, "recurring-detected", params()); expect(subs.tables[0].rows[0]).toMatchObject({ m: "netflix", mo: 49900, c: "monthly" });
  });
  it("a partner never sees another member's private account in any report, including by name or amount", () => {
    const owner = family(); populate(owner, "private", "Hidden Savings Pot");
    const d = S.db.db(), uid = S.db.newId(), mid = S.db.newId();
    d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, "pp@example.com", "P", "x", S.db.nowIso());
    d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, owner.household.id, uid, "P", "adult", "#000", S.db.nowIso());
    const partner = S.ctx.contextForUser({ id: uid, display_name: "P", email: "x" });
    for (const r of S.c.REPORTS) {
      const out = JSON.stringify(S.c.runReport(partner, r.id, params()));
      expect(out, r.id).not.toMatch(/Hidden Savings|netflix|Mystery|acme/i);
    }
    expect(S.c.runReport(partner, "spending-by-category", params()).figures[0].value).toBe(0);
  });
  it("totals-only accounts show a closing balance but no name or entries", () => {
    const owner = family(); populate(owner, "totals_only", "Joint FD");
    const d = S.db.db(), uid = S.db.newId(), mid = S.db.newId();
    d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, "pq@example.com", "Q", "x", S.db.nowIso());
    d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, owner.household.id, uid, "Q", "adult", "#000", S.db.nowIso());
    const partner = S.ctx.contextForUser({ id: uid, display_name: "Q", email: "x" });
    const act = S.c.runReport(partner, "account-activity", params());
    expect(JSON.stringify(act)).not.toMatch(/Joint FD/); expect(act.tables[0].rows[0]).toMatchObject({ acct: "Another member's account", in: null });
  });
  it("CSV neutralises spreadsheet formulas and uses plain decimals", () => {
    const ctx = family(), a = S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-01-01", visibility: "shared_details" });
    S.t.createTransaction(ctx, { accountId: a, kind: "expense", amountMinor: 123456, date: "2026-12-01", description: "=HYPERLINK(\"http://evil\")", categoryId: null, scope: "personal", skipRules: true });
    const csv = S.c.reportToCsv(S.c.runReport(ctx, "largest-entries", params()));
    expect(csv).toContain("'=HYPERLINK"); expect(csv).toContain("1234.56"); expect(csv).not.toMatch(/,=HYPERLINK/);
  });
  it("filters by account and refuses unknown reports", () => {
    const ctx = family(), a = populate(ctx), b = populate(ctx, "shared_details", "Second");
    const both = S.c.runReport(ctx, "spending-by-category", params()).figures[0].value, one = S.c.runReport(ctx, "spending-by-category", params({ accountId: a })).figures[0].value;
    expect(one).toBe(both / 2); void b;
    expect(() => S.c.runReport(ctx, "nope", params())).toThrow(/Unknown/);
  });
});
