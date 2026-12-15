import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
let S: any;
beforeAll(async () => {
  S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), g: await import("@/server/goals"), ctx: await import("@/server/context"), db: await import("@/server/db") };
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
const goal = (over: Record<string, unknown> = {}) => ({ name: "New laptop", kind: "goal", targetMinor: 1_200_000, targetDate: "2027-06-15", repeat: "none", targetMonths: null, essentialsOverrideMinor: null, accountId: null, visibility: "household", notes: null, ...over });
const cat = (ctx: any, name: string) => S.db.db().prepare("SELECT id FROM categories WHERE household_id=? AND name=?").get(ctx.household.id, name).id;

describe("creating goals", () => {
  it("validates and restricts to adults", () => {
    const ctx = family();
    expect(() => S.g.createGoal(ctx, goal({ name: " " }), TODAY)).toThrow(/name/);
    expect(() => S.g.createGoal(ctx, goal({ targetMinor: 0 }), TODAY)).toThrow(/greater than zero/);
    expect(() => S.g.createGoal(ctx, goal({ targetDate: "2026-12-01" }), TODAY)).toThrow(/in the future/);
    expect(() => S.g.createGoal(ctx, goal({ kind: "sinking_fund", targetDate: null }), TODAY)).toThrow(/needs the date/);
    expect(() => S.g.createGoal(ctx, goal({ repeat: "yearly" }), TODAY)).toThrow(/Only a sinking fund/);
    expect(() => S.g.createGoal(ctx, goal({ kind: "emergency", targetMinor: null, targetMonths: 40 }), TODAY)).toThrow(/between 1 and 24/);
    expect(() => S.g.createGoal({ ...ctx, role: "teen" }, goal(), TODAY)).toThrow(/adults/);
    expect(S.g.listGoals(ctx, {}, TODAY)).toHaveLength(0);
  });
  it("records money already set aside as the first entry", () => {
    const ctx = family();
    const id = S.g.createGoal(ctx, goal({ startingMinor: 250_000 }), TODAY);
    const g = S.g.goalWithProgress(ctx, id, TODAY);
    expect(g.saved_minor).toBe(250_000);
    expect(g.progress).toMatchObject({ percent: 20, remainingMinor: 950_000, monthsLeft: 6 });
    expect(S.g.listContributions(ctx, id)[0].note).toBe("Already set aside");
  });
});

describe("money set aside", () => {
  it("adds, takes out within limits, and refuses future dates", () => {
    const ctx = family(); const id = S.g.createGoal(ctx, goal(), TODAY);
    S.g.addContribution(ctx, id, { date: "2026-12-10", amountMinor: 500_000, direction: "in" }, TODAY);
    expect(() => S.g.addContribution(ctx, id, { date: "2026-12-16", amountMinor: 1, direction: "in" }, TODAY)).toThrow(/not in the future/);
    expect(() => S.g.addContribution(ctx, id, { date: TODAY, amountMinor: 0, direction: "in" }, TODAY)).toThrow(/greater than zero/);
    expect(() => S.g.addContribution(ctx, id, { date: TODAY, amountMinor: 500_001, direction: "out" }, TODAY)).toThrow(/more than is set aside/);
    S.g.addContribution(ctx, id, { date: TODAY, amountMinor: 200_000, direction: "out", note: "Repair" }, TODAY);
    expect(S.g.getGoal(ctx, id).saved_minor).toBe(300_000);
  });
  it("removing an entry cannot leave a negative total", () => {
    const ctx = family(); const id = S.g.createGoal(ctx, goal(), TODAY);
    S.g.addContribution(ctx, id, { date: TODAY, amountMinor: 500_000, direction: "in" }, TODAY);
    S.g.addContribution(ctx, id, { date: TODAY, amountMinor: 400_000, direction: "out" }, TODAY);
    const [out, inn] = S.g.listContributions(ctx, id);
    expect(() => S.g.removeContribution(ctx, id, inn.id)).toThrow(/negative/);
    S.g.removeContribution(ctx, id, out.id);
    expect(S.g.getGoal(ctx, id).saved_minor).toBe(500_000);
  });
  it("sets the total by recording the difference", () => {
    const ctx = family(); const id = S.g.createGoal(ctx, goal({ startingMinor: 100_000 }), TODAY);
    S.g.setSavedTotal(ctx, id, 350_000, TODAY); expect(S.g.getGoal(ctx, id).saved_minor).toBe(350_000);
    S.g.setSavedTotal(ctx, id, 50_000, TODAY); expect(S.g.getGoal(ctx, id).saved_minor).toBe(50_000);
    expect(() => S.g.setSavedTotal(ctx, id, -1, TODAY)).toThrow(/zero or more/);
  });
  it("shows a projected date only from recent saving", () => {
    const ctx = family(); const id = S.g.createGoal(ctx, goal(), TODAY);
    expect(S.g.goalWithProgress(ctx, id, TODAY).progress.projectedDate).toBeNull();
    S.g.addContribution(ctx, id, { date: "2026-11-20", amountMinor: 270_000, direction: "in" }, TODAY);
    const p = S.g.goalWithProgress(ctx, id, TODAY).progress;
    expect(p.recentMonthlyMinor).toBe(Math.round((270_000 / 90) * 30.4375));
    expect(p.projectedDate).not.toBeNull();
  });
});

describe("visibility and permissions", () => {
  it("private goals are invisible to others; household goals are shared; only the creator changes visibility", () => {
    const owner = family(); const partner = addAdult(owner); const kid = addAdult(owner, "child");
    const shared = S.g.createGoal(owner, goal({ name: "Holiday" }), TODAY);
    const mine = S.g.createGoal(owner, goal({ name: "Surprise gift", visibility: "private" }), TODAY);
    expect(S.g.listGoals(partner, {}, TODAY).map((g: any) => g.name)).toEqual(["Holiday"]);
    expect(() => S.g.getGoal(partner, mine)).toThrow(/not found/);
    S.g.addContribution(partner, shared, { date: TODAY, amountMinor: 1000, direction: "in" }, TODAY); // adults can add to household goals
    expect(() => S.g.addContribution(kid, shared, { date: TODAY, amountMinor: 1000, direction: "in" }, TODAY)).toThrow(/permission/);
    expect(S.g.listGoals(kid, {}, TODAY)).toHaveLength(1); // but can see it
    expect(() => S.g.updateGoal(partner, shared, goal({ name: "Holiday", visibility: "private" }), TODAY)).toThrow(/Only the person who added/);
  });
  it("another household sees nothing", () => {
    const a = family(), b = family(); const id = S.g.createGoal(a, goal(), TODAY);
    expect(S.g.listGoals(b, {}, TODAY)).toHaveLength(0);
    expect(() => S.g.getGoal(b, id)).toThrow(/not found/);
    expect(() => S.g.addContribution(b, id, { date: TODAY, amountMinor: 1, direction: "in" }, TODAY)).toThrow(/not found/);
    expect(() => S.g.deleteGoal(b, id)).toThrow(/not found/);
  });
});

describe("sinking funds", () => {
  it("rolls to the next round, takes out what was spent, and catches up missed rounds", () => {
    const ctx = family();
    const id = S.g.createGoal(ctx, goal({ name: "Car insurance", kind: "sinking_fund", targetMinor: 1_800_000, targetDate: "2027-02-10", repeat: "yearly", startingMinor: 1_800_000 }), TODAY);
    const r = S.g.startNextRound(ctx, id, 1_750_000, "2027-02-11");
    expect(r).toEqual({ nextDate: "2028-02-10", takenOutMinor: 1_750_000 });
    const g = S.g.getGoal(ctx, id);
    expect(g).toMatchObject({ saved_minor: 50_000, target_date: "2028-02-10", start_date: "2027-02-11" });
    const late = S.g.createGoal(ctx, goal({ name: "Old", kind: "sinking_fund", targetDate: "2026-12-20", repeat: "quarterly", startingMinor: 100 }), "2026-12-15");
    expect(S.g.startNextRound(ctx, late, 0, "2027-09-01").nextDate).toBe("2027-09-20"); // 20 Dec, 20 Mar, 20 Jun, 20 Sep
    const once = S.g.createGoal(ctx, goal(), TODAY);
    expect(() => S.g.startNextRound(ctx, once, 0, TODAY)).toThrow(/repeating sinking fund/);
  });
  it("never takes out more than is saved", () => {
    const ctx = family();
    const id = S.g.createGoal(ctx, goal({ kind: "sinking_fund", repeat: "yearly", startingMinor: 100_000 }), TODAY);
    expect(S.g.startNextRound(ctx, id, 900_000, "2027-06-16").takenOutMinor).toBe(100_000);
    expect(S.g.getGoal(ctx, id).saved_minor).toBe(0);
  });
});

describe("emergency fund", () => {
  const emergency = (over: Record<string, unknown> = {}) => goal({ name: "Emergency fund", kind: "emergency", targetMinor: null, targetDate: null, targetMonths: 6, ...over });
  function history(ctx: any) {
    const a = S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 50_000_000, openingDate: "2026-01-01", visibility: "shared_details" });
    const spend = (amt: number, date: string, c: string) => S.t.createTransaction(ctx, { accountId: a, kind: "expense", amountMinor: amt, date, description: "x", categoryId: cat(ctx, c), scope: "personal" });
    for (const m of ["2026-09", "2026-10", "2026-11"]) {
      spend(400_000, `${m}-05`, "Rent or home loan"); spend(100_000, `${m}-10`, "Groceries"); spend(50_000, `${m}-12`, "School and learning");
      spend(999_000, `${m}-15`, "Eating out"); // optional spending is not essential
    }
    return a;
  }
  it("measures months covered from essential and important spending, ignoring optional spending", () => {
    const ctx = family(); history(ctx);
    expect(S.g.monthlyEssentials(ctx, TODAY)).toEqual({ minor: 550_000, months: 3 });
    const id = S.g.createGoal(ctx, emergency({ startingMinor: 1_650_000 }), TODAY);
    const g = S.g.goalWithProgress(ctx, id, TODAY);
    expect(g.essentials).toEqual({ minor: 550_000, source: "history", months: 3 });
    expect(g.coverage).toMatchObject({ months: 3, targetMinor: 3_300_000, gapMinor: 1_650_000, state: "building" });
  });
  it("uses your own figure when given, and says nothing without data", () => {
    const ctx = family();
    const id = S.g.createGoal(ctx, emergency({ startingMinor: 500_000 }), TODAY);
    expect(S.g.goalWithProgress(ctx, id, TODAY).coverage.state).toBe("no_data");
    S.g.updateGoal(ctx, id, emergency({ essentialsOverrideMinor: 250_000 }), TODAY);
    const g = S.g.goalWithProgress(ctx, id, TODAY);
    expect(g.essentials.source).toBe("you");
    expect(g.coverage).toMatchObject({ months: 2, state: "building" });
  });
  it("needs at least two months of activity before inferring anything", () => {
    const ctx = family(); const a = S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-01-01", visibility: "shared_details" });
    S.t.createTransaction(ctx, { accountId: a, kind: "expense", amountMinor: 100_000, date: "2026-11-05", description: "x", categoryId: cat(ctx, "Groceries"), scope: "personal" });
    expect(S.g.monthlyEssentials(ctx, TODAY)).toBeNull();
  });
  it("allows one emergency fund per person", () => {
    const ctx = family(); S.g.createGoal(ctx, emergency(), TODAY);
    expect(() => S.g.createGoal(ctx, emergency({ name: "Again" }), TODAY)).toThrow(/already have an emergency fund/);
  });
});

describe("earmarks", () => {
  it("warns when goals tied to an account add up to more than it holds", () => {
    const ctx = family();
    const acc = S.a.createAccount(ctx, { name: "Savings", kind: "deposit", currency: "INR", openingBalanceMinor: 1_000_000, openingDate: "2026-01-01", visibility: "shared_details" });
    const g1 = S.g.createGoal(ctx, goal({ accountId: acc, startingMinor: 700_000 }), TODAY);
    expect(S.g.earmarkWarnings(ctx, TODAY)).toEqual([]);
    S.g.createGoal(ctx, goal({ name: "Second", accountId: acc, startingMinor: 500_000 }), TODAY);
    expect(S.g.earmarkWarnings(ctx, TODAY)).toEqual([expect.objectContaining({ name: "Savings", balanceMinor: 1_000_000, earmarkedMinor: 1_200_000 })]);
    expect(S.g.getGoal(ctx, g1).account_name).toBe("Savings");
  });
  it("does not reveal an account the viewer cannot see", () => {
    const owner = family(); const partner = addAdult(owner);
    const priv = S.a.createAccount(owner, { name: "Secret", kind: "deposit", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-01-01", visibility: "private" });
    const id = S.g.createGoal(owner, goal({ accountId: priv, startingMinor: 100 }), TODAY);
    expect(S.g.getGoal(owner, id).account_name).toBe("Secret");
    expect(S.g.getGoal(partner, id).account_name).toBeNull();
    expect(S.g.earmarkWarnings(partner, TODAY)).toEqual([]);
  });
});
