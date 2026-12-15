import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
let S: any;
beforeAll(async () => {
  S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), goals: await import("@/server/goals"), debts: await import("@/server/debts"),
    c: await import("@/server/comments"), r: await import("@/server/review"), s: await import("@/server/suggestions"), nw: await import("@/server/networth"), al: await import("@/server/alerts"),
    rep: await import("@/server/reports"), data: await import("@/server/data"), auth: await import("@/server/auth"), bills: await import("@/server/bills"), ctx: await import("@/server/context"), db: await import("@/server/db"), dates: await import("@/domain/dates") };
});
const PW = "a-good-long-password";
let n = 0;
function family(name?: string) {
  n++; const d = S.db.db(); const uid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `d${n}@example.com`, `U${n}`, S.auth.hashPassword(PW), S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: name ?? `Family ${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: `d${n}@example.com` });
}
function addMember(ctx: any, role = "adult") {
  const d = S.db.db(); const uid = S.db.newId(), mid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `p${++n}@example.com`, "Partner", S.auth.hashPassword(PW), S.db.nowIso());
  d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, ctx.household.id, uid, "Partner", role, "#000", S.db.nowIso());
  return S.ctx.contextForUser({ id: uid, display_name: "Partner", email: `p${n}@example.com` });
}
const TODAY = "2026-12-15";
const cat = (ctx: any, name: string) => S.db.db().prepare("SELECT id FROM categories WHERE household_id=? AND name=?").get(ctx.household.id, name).id;
const acct = (ctx: any, kind = "bank", opening = 10_000_000, visibility = "shared_details", name = "Main") => S.a.createAccount(ctx, { name, kind, currency: "INR", openingBalanceMinor: opening, openingDate: "2026-01-01", visibility });
const tx = (ctx: any, a: string, kind: string, amt: number, date: string, c: string | null, desc = "x") => S.t.createTransaction(ctx, { accountId: a, kind, amountMinor: amt, date, description: desc, categoryId: c ? cat(ctx, c) : null, scope: "personal" });
const goal = { name: "Trip", kind: "goal", targetMinor: 1_200_000, targetDate: "2027-06-15", repeat: "none", targetMonths: null, essentialsOverrideMinor: null, accountId: null, visibility: "household", notes: null, startingMinor: 100 };
const debt = { name: "Loan", kind: "personal_loan", lender: null, balanceMinor: 1_000_000, rateBp: 1200, paymentMinor: 50_000, dueDay: null, accountId: null, visibility: "household", notes: null };
const countAll = () => {
  const d = S.db.db();
  const tables = (d.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map((t) => t.name).filter((x) => !["users", "sessions", "audit_events", "login_attempts", "schema_migrations"].includes(x));
  return Object.fromEntries(tables.map((t) => [t, (d.prepare(`SELECT COUNT(*) c FROM "${t}"`).get() as { c: number }).c]));
};
function populate(ctx: any) {
  const a = acct(ctx), card = acct(ctx, "card", -500_000, "shared_details", "Card");
  tx(ctx, a, "expense", 100_000, "2026-12-01", "Groceries"); tx(ctx, a, "income", 5_000_000, "2026-12-01", null, "Salary");
  S.bills.createBill(ctx, { name: "Rent", kind: "rent", amountMinor: 1_000_000, frequency: "monthly", startDate: "2026-12-05", accountId: a, categoryId: null, visibility: "household", direction: "out", remindDays: 3, notes: null, estimate: false, endDate: null });
  const g = S.goals.createGoal(ctx, goal, TODAY), dd = S.debts.createDebt(ctx, debt, TODAY);
  S.c.addComment(ctx, "goal", g, "hi"); S.r.addNote(ctx, "2026-11", "went_well", "ok"); S.s.dismissSuggestion(ctx, "k");
  S.nw.saveSnapshot(ctx, S.nw.netWorth(ctx, TODAY)); S.al.saveAlertSettings(ctx, { lowBalanceMinor: 1000, largeSpendMinor: 5000 });
  return { a, card, g, dd };
}

describe("deleting leaves nothing behind", () => {
  it("deleting a household removes every row that belongs to it", () => {
    const baseline = countAll(); // nothing has been created before this test runs
    const ctx = family("Gone Family"); populate(ctx);
    expect(Object.values(countAll()).reduce((x: number, y: any) => x + y, 0)).toBeGreaterThan(Object.values(baseline).reduce((x: number, y: any) => x + y, 0));
    expect(() => S.data.deleteHousehold(ctx, "wrong-password", "Gone Family")).toThrow(/not right/);
    expect(() => S.data.deleteHousehold(ctx, PW, "gone family")).toThrow(/exactly/);
    S.data.deleteHousehold(ctx, PW, "Gone Family");
    expect(countAll()).toEqual(baseline);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM audit_events WHERE household_id=?").get(ctx.household.id).c).toBe(0);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM audit_events WHERE action='household.deleted'").get().c).toBe(1);
  });
  it("only the owner can delete the household", () => {
    const owner = family(), partner = addMember(owner);
    expect(() => S.data.deleteHousehold(partner, PW, owner.household.name)).toThrow(/owner/);
  });
});

describe("deleting your own sign-in account", () => {
  it("a member leaves with what they own, others keep the rest", () => {
    const owner = family(), partner = addMember(owner);
    const mine = acct(partner, "bank", 100, "shared_details", "Partner account"); tx(partner, mine, "expense", 500, "2026-12-01", "Groceries");
    const ownersAcc = acct(owner); tx(owner, ownersAcc, "expense", 700, "2026-12-01", "Groceries");
    expect(() => S.data.deleteMyAccount(partner, PW, "nope")).toThrow(/Type DELETE/);
    expect(() => S.data.deleteMyAccount(partner, "bad", "DELETE")).toThrow(/not right/);
    S.data.deleteMyAccount(partner, PW, "delete");
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM users WHERE id=?").get(partner.userId).c).toBe(0);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM members WHERE id=?").get(partner.memberId).c).toBe(0);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM accounts WHERE id=?").get(mine).c).toBe(0);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM transactions WHERE account_id=?").get(mine).c).toBe(0);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM transactions WHERE account_id=?").get(ownersAcc).c).toBe(1);
  });
  it("an owner of a shared household must delete the household; a sole owner can leave", () => {
    const owner = family(); addMember(owner);
    expect(() => S.data.deleteMyAccount(owner, PW, "DELETE")).toThrow(/delete the whole household/i);
    const solo = family(); populate(solo);
    S.data.deleteMyAccount(solo, PW, "DELETE");
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM households WHERE id=?").get(solo.household.id).c).toBe(0);
  });
});

describe("export", () => {
  it("contains what you can see and nothing secret or private to others", () => {
    const owner = family(), partner = addMember(owner);
    const shared = acct(owner), priv = acct(owner, "bank", 100, "private", "Secret account"), totals = acct(owner, "bank", 100, "totals_only", "Totals only");
    tx(owner, shared, "expense", 123_400, "2026-12-01", "Groceries", "Big shop"); tx(owner, priv, "expense", 5, "2026-12-01", "Groceries", "Hidden thing"); tx(owner, totals, "expense", 6, "2026-12-01", "Groceries", "Totals thing");
    S.debts.createDebt(owner, { ...debt, name: "Private debt", visibility: "private" }, TODAY);
    const mine = S.data.exportData(owner), theirs = S.data.exportData(partner);
    const text = JSON.stringify(theirs);
    expect(mine.accounts.map((a: any) => a.name).sort()).toEqual(["Main", "Secret account", "Totals only"].sort());
    expect(theirs.accounts.map((a: any) => a.name)).toEqual(["Main"]);
    expect(text).not.toMatch(/Hidden thing|Totals thing|Secret account|Private debt/);
    expect(theirs.transactions).toHaveLength(1);
    expect(mine.transactions).toHaveLength(3);
    expect(text).not.toMatch(/password|token|session|scrypt/i);
    expect(theirs.format).toBe("hearth-export");
  });
  it("csv neutralises formulas and quotes properly", () => {
    const ctx = family(); const a = acct(ctx);
    tx(ctx, a, "expense", 1000, "2026-12-01", "Groceries", '=HYPERLINK("http://x")'); tx(ctx, a, "expense", 1000, "2026-12-02", "Groceries", "milk, bread");
    const csv = S.data.transactionsCsv(ctx);
    expect(csv).toContain("'=HYPERLINK"); expect(csv).not.toMatch(/,=HYPERLINK/); expect(csv).toContain('"milk, bread"');
    expect(csv.split("\r\n")[0]).toBe("Date,Account,Kind,Amount,Currency,Description,Category,Scope,Notes,Source,Confirmed");
    expect(csv).toContain("-10.00");
  });
  it("the activity log is for the owner and holds no details", () => {
    const owner = family(), partner = addMember(owner); populate(owner);
    expect(() => S.data.activityLog(partner)).toThrow(/owner/);
    const log = S.data.activityLog(owner); expect(log.length).toBeGreaterThan(0);
    expect(JSON.stringify(log)).not.toMatch(/Groceries|Salary|Trip/);
  });
});

describe("net worth", () => {
  it("adds assets, subtracts cards and loans, counts typed debts once, and respects visibility", () => {
    const owner = family(), partner = addMember(owner);
    acct(owner, "bank", 10_000_000); acct(owner, "investment", 5_000_000, "shared_details", "Funds"); const card = acct(owner, "card", -500_000, "shared_details", "Card");
    acct(owner, "bank", 9_000_000, "private", "Secret");
    S.debts.createDebt(owner, { ...debt, name: "Linked loan", accountId: card }, TODAY); // balance already on the card account
    S.debts.createDebt(owner, { ...debt, balanceMinor: 2_000_000 }, TODAY);
    const nw = S.nw.netWorth(owner, TODAY);
    expect(nw.assetsMinor).toBe(24_000_000); expect(nw.liabilitiesMinor).toBe(500_000 + 2_000_000); expect(nw.netMinor).toBe(24_000_000 - 2_500_000);
    expect(nw.debtsAlreadyCounted).toBe(1); expect(nw.investableMinor).toBe(24_000_000);
    const p = S.nw.netWorth(partner, TODAY);
    expect(p.assetsMinor).toBe(15_000_000); expect(p.assets.map((x: any) => x.name)).not.toContain("Secret");
  });
  it("totals-only accounts count but are not named; other currencies are left out", () => {
    const owner = family(), partner = addMember(owner);
    acct(owner, "bank", 1_000_000, "totals_only", "Hidden name");
    S.a.createAccount(owner, { name: "USD", kind: "bank", currency: "USD", openingBalanceMinor: 99_999, openingDate: "2026-01-01", visibility: "shared_details" });
    const p = S.nw.netWorth(partner, TODAY);
    expect(p.assetsMinor).toBe(1_000_000); expect(p.otherCurrency).toBe(1);
    expect(JSON.stringify(p.assets)).not.toContain("Hidden name");
  });
  it("keeps one snapshot per person per day", () => {
    const ctx = family(); acct(ctx, "bank", 100);
    S.nw.saveSnapshot(ctx, S.nw.netWorth(ctx, "2026-12-14")); S.nw.saveSnapshot(ctx, S.nw.netWorth(ctx, TODAY));
    acct(ctx, "bank", 400); S.nw.saveSnapshot(ctx, S.nw.netWorth(ctx, TODAY));
    const s = S.nw.snapshots(ctx); expect(s.map((x: any) => x.date)).toEqual(["2026-12-14", TODAY]); expect(s[1].assets_minor).toBe(500);
  });
});

describe("reports", () => {
  it("totals, months, categories, left-over share and largest expenses", () => {
    const ctx = family(); const a = acct(ctx);
    tx(ctx, a, "income", 10_000_000, "2026-11-01", null, "Salary"); tx(ctx, a, "expense", 2_000_000, "2026-11-10", "Groceries"); tx(ctx, a, "expense", 500_000, "2026-12-02", "Eating out");
    tx(ctx, a, "income", 10_000_000, "2026-12-01", null, "Salary");
    const r = S.rep.buildReport(ctx, S.dates.customPeriod("2026-11-01", "2026-12-31"));
    expect(r.totals).toEqual({ inMinor: 20_000_000, outMinor: 2_500_000, netMinor: 17_500_000 }); expect(r.leftOverPercent).toBe(88);
    expect(r.months.map((m: any) => m.month)).toEqual(["2026-11", "2026-12"]); expect(r.months[0].outMinor).toBe(2_000_000);
    expect(r.categories[0]).toMatchObject({ name: "Groceries", minor: 2_000_000, sharePercent: 80 });
    expect(r.largest[0]).toMatchObject({ amount_minor: -2_000_000 });
    const csv = S.rep.reportCsv(r); expect(csv).toContain("Month,2026-11,"); expect(csv).toContain("Category,Groceries,,20000.00,");
  });
  it("totals-only accounts count in totals but are not itemised, and others see less", () => {
    const owner = family(), partner = addMember(owner); const t = acct(owner, "bank", 100, "totals_only", "T"); const s = acct(owner);
    tx(owner, t, "expense", 300_000, "2026-12-02", "Groceries"); tx(owner, s, "expense", 100_000, "2026-12-03", "Groceries");
    const r = S.rep.buildReport(partner, S.dates.customPeriod("2026-12-01", "2026-12-31"));
    expect(r.totals.outMinor).toBe(400_000); expect(r.notItemisedMinor).toBe(300_000); expect(r.totalsOnlyAccounts).toBe(1);
    expect(r.largest).toHaveLength(1);
  });
  it("no income gives no percentage", () => {
    const ctx = family(); const a = acct(ctx); tx(ctx, a, "expense", 100, "2026-12-02", "Groceries");
    expect(S.rep.buildReport(ctx, S.dates.customPeriod("2026-12-01", "2026-12-31")).leftOverPercent).toBeNull();
  });
});

describe("alerts", () => {
  it("fire from settings and what you can see, and never for hidden accounts", () => {
    const owner = family(), partner = addMember(owner);
    const low = acct(owner, "bank", 5_000, "shared_details", "Low one"), hid = acct(owner, "bank", 10, "private", "Hidden low");
    const big = tx(owner, low, "expense", 400_000, "2026-12-14", "Groceries", "Furniture");
    expect(S.al.alertsFor(owner, TODAY).filter((a: any) => /low|large/.test(a.key))).toEqual([]);
    S.al.saveAlertSettings(owner, { lowBalanceMinor: 100_000, largeSpendMinor: 300_000 });
    const mine = S.al.alertsFor(owner, TODAY), keys = mine.map((a: any) => a.key);
    expect(keys).toContain(`low:${low}`); expect(keys).toContain(`low:${hid}`); expect(keys).toContain(`large:${big}`);
    S.al.saveAlertSettings(partner, { lowBalanceMinor: 100_000, largeSpendMinor: null });
    const theirs = S.al.alertsFor(partner, TODAY).map((a: any) => a.key);
    expect(theirs).toContain(`low:${low}`); expect(theirs).not.toContain(`low:${hid}`); expect(theirs.some((k: string) => k.startsWith("large:"))).toBe(false);
    expect(() => S.al.saveAlertSettings(owner, { lowBalanceMinor: -1, largeSpendMinor: null })).toThrow(/zero or more/);
    expect(() => S.al.saveAlertSettings(owner, { lowBalanceMinor: null, largeSpendMinor: 0 })).toThrow(/above zero/);
  });
  it("puts attention items before heads-ups", () => {
    const ctx = family(); acct(ctx, "bank", 5);
    S.al.saveAlertSettings(ctx, { lowBalanceMinor: 100, largeSpendMinor: null });
    S.debts.createDebt(ctx, debt, "2026-09-01");
    const list = S.al.alertsFor(ctx, TODAY); expect(list[0].level).toBe("attention"); expect(list.some((a: any) => a.key === "debts-stale")).toBe(true);
    expect(list.findIndex((a: any) => a.level === "heads_up")).toBeGreaterThan(list.findLastIndex((a: any) => a.level === "attention"));
  });
});
