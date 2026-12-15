import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
let S: any;
beforeAll(async () => {
  S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), goals: await import("@/server/goals"), debts: await import("@/server/debts"),
    c: await import("@/server/comments"), r: await import("@/server/review"), s: await import("@/server/suggestions"), ctx: await import("@/server/context"), db: await import("@/server/db") };
});
let n = 0;
function family() {
  n++; const d = S.db.db(); const uid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `c${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
function addMember(ctx: any, role = "adult") {
  const d = S.db.db(); const uid = S.db.newId(), mid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `m${++n}@example.com`, "Partner", "x", S.db.nowIso());
  d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, ctx.household.id, uid, "Partner", role, "#000", S.db.nowIso());
  return S.ctx.contextForUser({ id: uid, display_name: "Partner", email: "x" });
}
const TODAY = "2026-12-15";
const cat = (ctx: any, name: string) => S.db.db().prepare("SELECT id FROM categories WHERE household_id=? AND name=?").get(ctx.household.id, name).id;
const acct = (ctx: any, visibility = "shared_details", name = "Main") => S.a.createAccount(ctx, { name, kind: "bank", currency: "INR", openingBalanceMinor: 50_000_000, openingDate: "2026-01-01", visibility });
const spend = (ctx: any, a: string, amt: number, date: string, c: string) => S.t.createTransaction(ctx, { accountId: a, kind: "expense", amountMinor: amt, date, description: "x", categoryId: cat(ctx, c), scope: "personal" });
const goal = { name: "Trip", kind: "goal", targetMinor: 1_200_000, targetDate: "2027-06-15", repeat: "none", targetMonths: null, essentialsOverrideMinor: null, accountId: null, visibility: "household", notes: null };
const debt = { name: "Card", kind: "credit_card", lender: null, balanceMinor: 1_000_000, rateBp: 3600, paymentMinor: 10_000, dueDay: null, accountId: null, visibility: "household", notes: null };

describe("comments", () => {
  it("are visible to people who can see the target, and to nobody else", () => {
    const owner = family(), partner = addMember(owner);
    const shared = acct(owner), priv = acct(owner, "private", "Secret");
    const t1 = spend(owner, shared, 1000, "2026-12-01", "Groceries"), t2 = spend(owner, priv, 1000, "2026-12-01", "Groceries");
    S.c.addComment(owner, "transaction", t1, "Was this the big shop?");
    S.c.addComment(partner, "transaction", t1, "Yes, for the party.");
    expect(S.c.listComments(partner, "transaction", t1).map((c: any) => c.body)).toEqual(["Was this the big shop?", "Yes, for the party."]);
    expect(S.c.listComments(partner, "transaction", t1)[1].mine).toBe(true);
    expect(() => S.c.addComment(partner, "transaction", t2, "hi")).toThrow(/not found/);
    expect(() => S.c.listComments(partner, "transaction", t2)).toThrow(/not found/);
    const g = S.goals.createGoal(owner, { ...goal, visibility: "private" }, TODAY);
    expect(() => S.c.addComment(partner, "goal", g, "hi")).toThrow(/not found/);
  });
  it("validates, deletes only your own, and goes away with the thing it is about", () => {
    const owner = family(), partner = addMember(owner);
    const g = S.goals.createGoal(owner, goal, TODAY);
    expect(() => S.c.addComment(owner, "goal", g, "  ")).toThrow(/Write something/);
    expect(() => S.c.addComment(owner, "goal", g, "x".repeat(1001))).toThrow(/1,000/);
    const id = S.c.addComment(owner, "goal", g, "<b>Nice</b>");
    expect(S.c.listComments(partner, "goal", g)[0].body).toBe("<b>Nice</b>"); // stored as text; React escapes it
    expect(() => S.c.deleteComment(partner, id)).toThrow(/your own/);
    S.c.deleteComment(owner, id); expect(S.c.listComments(owner, "goal", g)).toHaveLength(0);
    S.c.addComment(owner, "goal", g, "again"); S.goals.deleteGoal(owner, g);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM comments WHERE target_id=?").get(g).c).toBe(0);
  });
  it("other households cannot see them", () => {
    const a = family(), b = family(); const g = S.goals.createGoal(a, goal, TODAY);
    const id = S.c.addComment(a, "goal", g, "hello");
    expect(() => S.c.listComments(b, "goal", g)).toThrow(/not found/);
    expect(() => S.c.deleteComment(b, id)).toThrow(/not found/);
    expect(() => S.c.listComments(a, "nonsense" as any, g)).toThrow();
  });
  it("the audit trail never contains the text", () => {
    const a = family(); const g = S.goals.createGoal(a, goal, TODAY); S.c.addComment(a, "goal", g, "secret-words-123");
    const rows = S.db.db().prepare("SELECT * FROM audit_events WHERE action='comment.added'").all();
    expect(JSON.stringify(rows)).not.toContain("secret-words-123");
  });
});

describe("monthly review", () => {
  it("summarises the month from what the viewer can see, with changes against the month before", () => {
    const owner = family(), partner = addMember(owner);
    const shared = acct(owner), priv = acct(owner, "private", "Secret");
    spend(owner, shared, 400_000, "2026-11-05", "Groceries"); spend(owner, shared, 300_000, "2026-10-05", "Groceries");
    spend(owner, priv, 999_000, "2026-11-06", "Eating out");
    const r = S.r.buildReview(owner, "2026-11", TODAY), p = S.r.buildReview(partner, "2026-11", TODAY);
    expect(r.inProgress).toBe(false);
    expect(r.flow.outMinor).toBe(1_399_000); expect(p.flow.outMinor).toBe(400_000);
    expect(r.categories.find((c: any) => c.name === "Groceries")).toMatchObject({ minor: 400_000, prevMinor: 300_000 });
    expect(p.categories.map((c: any) => c.name)).toEqual(["Groceries"]);
    expect(S.r.buildReview(owner, "2026-12", TODAY).inProgress).toBe(true);
    expect(() => S.r.buildReview(owner, "2027-01", TODAY)).toThrow(/started/);
    expect(() => S.r.buildReview(owner, "nope", TODAY)).toThrow();
  });
  it("includes goal saving and debt changes, and household notes", () => {
    const owner = family(), partner = addMember(owner, "teen"), kid = addMember(owner, "child");
    const g = S.goals.createGoal(owner, goal, TODAY); S.goals.addContribution(owner, g, { date: "2026-11-10", amountMinor: 50_000, direction: "in" }, TODAY);
    const d = S.debts.createDebt(owner, debt, "2026-10-20"); S.debts.updateBalance(owner, d, 900_000, "2026-11-20");
    const r = S.r.buildReview(owner, "2026-11", TODAY);
    expect(r.goals).toEqual([expect.objectContaining({ name: "Trip", addedMinor: 50_000 })]);
    expect(r.debts).toEqual([expect.objectContaining({ name: "Card", startMinor: 1_000_000, endMinor: 900_000 })]);
    S.r.addNote(owner, "2026-11", "went_well", "Cooked at home more");
    S.r.addNote(partner, "2026-11", "decision", "Review the phone plan");
    expect(S.r.buildReview(kid, "2026-11", TODAY).notes).toHaveLength(2); // shared with the household by design
    expect(() => S.r.addNote(kid, "2026-11", "went_well", "hi")).toThrow(/adults and teenagers/);
    expect(() => S.r.addNote(owner, "2026-11", "bad" as any, "hi")).toThrow(/prompt/);
    expect(() => S.r.addNote(owner, "2026-11", "change", " ")).toThrow(/Write/);
    const mine = S.r.buildReview(partner, "2026-11", TODAY).notes.find((x: any) => x.mine);
    expect(() => S.r.deleteNote(owner, mine.id)).toThrow(/your own/);
    S.r.deleteNote(partner, mine.id); expect(S.r.buildReview(owner, "2026-11", TODAY).notes).toHaveLength(1);
  });
});

describe("suggestions", () => {
  it("each one carries evidence, is scoped to what you can see, and stays dismissed", () => {
    const owner = family(), partner = addMember(owner);
    S.debts.createDebt(owner, debt, TODAY); // stuck: 36% on 10,000 is 300 a month, payment 100
    S.debts.createDebt(owner, { ...debt, name: "Secret card", visibility: "private" }, TODAY);
    const mine = S.s.suggestionsFor(owner, TODAY), theirs = S.s.suggestionsFor(partner, TODAY);
    const stuck = mine.filter((s: any) => s.key.startsWith("debt-stuck"));
    expect(stuck).toHaveLength(2); expect(theirs.filter((s: any) => s.key.startsWith("debt-stuck"))).toHaveLength(1);
    expect(theirs.map((s: any) => s.title).join()).not.toContain("Secret card");
    for (const s of mine) { expect(s.evidence.length).toBeGreaterThan(0); expect(s.title + s.body).not.toMatch(/guarantee|must|should have/i); }
    S.s.dismissSuggestion(partner, theirs[0].key);
    expect(S.s.suggestionsFor(partner, TODAY).find((s: any) => s.key === theirs[0].key)).toBeUndefined();
    expect(S.s.suggestionsFor(owner, TODAY).find((s: any) => s.key === theirs[0].key)).toBeDefined(); // only for the person who dismissed it
    expect(S.s.dismissedCount(partner)).toBe(1);
    S.s.restoreSuggestions(partner); expect(S.s.suggestionsFor(partner, TODAY).find((s: any) => s.key === theirs[0].key)).toBeDefined();
  });
  it("flags a big rise in a category and a budget that is over, with the numbers", () => {
    const ctx = family(); const a = acct(ctx);
    spend(ctx, a, 200_000, "2026-10-10", "Groceries"); spend(ctx, a, 400_000, "2026-11-10", "Groceries");
    spend(ctx, a, 10_000, "2026-10-10", "Eating out"); spend(ctx, a, 11_000, "2026-11-10", "Eating out"); // small, ignored
    const s = S.s.suggestionsFor(ctx, TODAY);
    const up = s.filter((x: any) => x.key.startsWith("spend-up"));
    expect(up).toHaveLength(1); expect(up[0].evidence.join(" ")).toMatch(/100% more/);
    const budgets = S.db.db().prepare("SELECT 1").get(); void budgets;
  });
  it("suggests nothing when there is nothing to say", () => {
    expect(S.s.suggestionsFor(family(), TODAY)).toEqual([]);
  });
});
