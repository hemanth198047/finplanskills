import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
let S: any;
beforeAll(async () => {
  S = { h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), b: await import("@/server/bills"), ctx: await import("@/server/context"), db: await import("@/server/db") };
});

let n = 0;
function family() {
  n++;
  const d = S.db.db(); const uid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `b${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: "x" });
}
/** A second adult in the same household. */
function addAdult(ctx: any, role = "adult") {
  const d = S.db.db(); const uid = S.db.newId(); const mid = S.db.newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `p${++n}@example.com`, "Partner", "x", S.db.nowIso());
  d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(mid, ctx.household.id, uid, "Partner", role, "#000", S.db.nowIso());
  return S.ctx.contextForUser({ id: uid, display_name: "Partner", email: "x" });
}
const bill = (over: Record<string, unknown> = {}) => ({ name: "Electricity", kind: "bill", amountMinor: 245000, estimate: false, accountId: null, categoryId: null, frequency: "monthly", startDate: "2026-12-10", endDate: null, remindDays: 3, visibility: "household", direction: "out", notes: null, ...over });
const TODAY = "2026-12-15";

describe("creating bills", () => {
  it("validates input and restricts creation to adults", () => {
    const ctx = family();
    expect(() => S.b.createBill(ctx, bill({ name: " " }))).toThrow(/name/);
    expect(() => S.b.createBill(ctx, bill({ amountMinor: 0 }))).toThrow(/greater than zero/);
    expect(() => S.b.createBill(ctx, bill({ startDate: "2026-02-30" }))).toThrow(/valid/);
    expect(() => S.b.createBill(ctx, bill({ endDate: "2026-01-01" }))).toThrow(/cannot be before/);
    expect(() => S.b.createBill(ctx, bill({ remindDays: 99 }))).toThrow(/reminder/);
    expect(() => S.b.createBill(ctx, bill({ categoryId: "nope" }))).toThrow(/category/);
    expect(() => S.b.createBill({ ...ctx, role: "child" }, bill())).toThrow(/adults/);
    expect(S.b.listBills(ctx)).toHaveLength(0);
  });
});

describe("visibility", () => {
  it("private bills are invisible to others, and owners cannot override", () => {
    const owner = family(); const partner = addAdult(owner);
    const shared = S.b.createBill(owner, bill({ name: "Rent", visibility: "household" }));
    const mine = S.b.createBill(owner, bill({ name: "Gift", visibility: "private" }));
    expect(S.b.listBills(partner).map((b: any) => b.name)).toEqual(["Rent"]);
    expect(() => S.b.getBill(partner, mine)).toThrow(/not found/);
    expect(S.b.occurrences(partner, "2026-12-01", "2026-12-31", TODAY).map((o: any) => o.bill.name)).toEqual(["Rent"]);
    expect(S.b.getBill(partner, shared).canEdit).toBe(true); // adults can edit household bills
    expect(S.b.buildIcs(partner, TODAY)).not.toContain("Gift");
    expect(S.b.buildIcs(owner, TODAY)).toContain("Gift");
  });
  it("only the creator can change who sees a household bill", () => {
    const owner = family(); const partner = addAdult(owner);
    const id = S.b.createBill(owner, bill());
    expect(() => S.b.updateBill(partner, id, bill({ visibility: "private" }))).toThrow(/Only the person who added/);
    S.b.updateBill(partner, id, bill({ name: "Electricity (BESCOM)" })); // other edits are fine
    expect(S.b.getBill(owner, id).name).toBe("Electricity (BESCOM)");
    S.b.updateBill(owner, id, bill({ visibility: "private" }));
    expect(() => S.b.getBill(partner, id)).toThrow(/not found/);
  });
  it("another household sees nothing", () => {
    const a = family(), b = family();
    const id = S.b.createBill(a, bill());
    expect(S.b.listBills(b)).toHaveLength(0);
    expect(() => S.b.getBill(b, id)).toThrow(/not found/);
    expect(() => S.b.settle(b, id, "2026-12-10", { type: "skip" })).toThrow(/not found/);
  });
  it("hides the pay-from account name from members who cannot see that account", () => {
    const owner = family(); const partner = addAdult(owner);
    const acc = S.a.createAccount(owner, { name: "Secret savings", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-01-01", visibility: "private" });
    const id = S.b.createBill(owner, bill({ accountId: acc }));
    expect(S.b.getBill(owner, id).account_name).toBe("Secret savings");
    expect(S.b.getBill(partner, id).account_name).toBeNull();
  });
});

describe("occurrences and status", () => {
  it("lists due dates with status, and skips stale unsettled ones", () => {
    const ctx = family();
    S.b.createBill(ctx, bill({ startDate: "2026-01-10" }));
    const occ = S.b.occurrences(ctx, "2026-01-01", "2027-01-31", TODAY);
    expect(occ.map((o: any) => o.dueDate)).toEqual(["2026-11-10", "2026-12-10", "2027-01-10"].filter((d) => d >= "2026-10-31")); // only the last 45 days back
    expect(occ.find((o: any) => o.dueDate === "2026-12-10").status).toBe("overdue");
    expect(occ.find((o: any) => o.dueDate === "2027-01-10").status).toBe("upcoming");
  });
  it("paused bills do not appear", () => {
    const ctx = family();
    const id = S.b.createBill(ctx, bill());
    S.b.setBillActive(ctx, id, false);
    expect(S.b.occurrences(ctx, "2026-12-01", "2026-12-31", TODAY)).toHaveLength(0);
    S.b.setBillActive(ctx, id, true);
    expect(S.b.occurrences(ctx, "2026-12-01", "2026-12-31", TODAY)).toHaveLength(1);
  });
});

describe("settling", () => {
  it("suggests a matching payment, links it only on confirmation, and never reuses it", () => {
    const ctx = family();
    const acc = S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 1_000_000, openingDate: "2026-01-01", visibility: "private" });
    const id = S.b.createBill(ctx, bill({ accountId: acc }));
    const txId = S.t.createTransaction(ctx, { accountId: acc, kind: "expense", amountMinor: 245000, date: "2026-12-11", description: "BESCOM electricity", scope: "personal" });
    const o = S.b.occurrences(ctx, "2026-12-01", "2026-12-31", TODAY, { withMatches: true })[0];
    expect(o.status).toBe("overdue");
    expect(o.matches[0].txnId).toBe(txId);
    expect(o.settled).toBeNull(); // suggested only
    S.b.settle(ctx, id, "2026-12-10", { type: "link", transactionId: txId });
    const after = S.b.occurrences(ctx, "2026-12-01", "2026-12-31", TODAY)[0];
    expect(after.status).toBe("paid");
    expect(after.settled.transactionId).toBe(txId);
    expect(() => S.b.settle(ctx, id, "2026-12-10", { type: "skip" })).toThrow(/already settled/);
    // the same transaction cannot pay another bill
    const id2 = S.b.createBill(ctx, bill({ name: "Other", accountId: acc }));
    expect(() => S.b.settle(ctx, id2, "2026-12-10", { type: "link", transactionId: txId })).toThrow(/cannot be linked/);
  });

  it("records a new payment as a transaction and links it; undo re-opens but keeps the transaction", () => {
    const ctx = family();
    const acc = S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 1_000_000, openingDate: "2026-01-01", visibility: "private" });
    const id = S.b.createBill(ctx, bill());
    S.b.settle(ctx, id, "2026-12-10", { type: "record", accountId: acc, date: "2026-12-12", amountMinor: 250000 });
    const t = S.db.db().prepare("SELECT * FROM transactions WHERE household_id=? AND description='Electricity'").get(ctx.household.id);
    expect(t).toMatchObject({ amount_minor: -250000, date: "2026-12-12", kind: "expense", scope: "shared" });
    expect(S.b.occurrences(ctx, "2026-12-01", "2026-12-31", TODAY)[0]).toMatchObject({ status: "paid", amountMinor: 250000 });
    S.b.undoSettle(ctx, id, "2026-12-10");
    expect(S.b.occurrences(ctx, "2026-12-01", "2026-12-31", TODAY)[0].status).toBe("overdue");
    expect(S.db.db().prepare("SELECT COUNT(*) n FROM transactions WHERE household_id=? AND description='Electricity'").get(ctx.household.id).n).toBe(1);
  });

  it("mark paid without a transaction, skip, and reject dates that are not due dates", () => {
    const ctx = family();
    const id = S.b.createBill(ctx, bill());
    S.b.settle(ctx, id, "2026-12-10", { type: "mark_paid", date: "2026-12-10", amountMinor: 245000 });
    expect(() => S.b.settle(ctx, id, "2026-12-11", { type: "skip" })).toThrow(/not a due date/);
    S.b.settle(ctx, id, "2027-01-10", { type: "skip" });
    const occ = S.b.occurrences(ctx, "2026-12-01", "2027-01-31", TODAY);
    expect(occ.map((o: any) => o.status)).toEqual(["paid", "skipped"]);
    expect(S.b.history(ctx, id)).toHaveLength(2);
  });

  it("a child cannot settle a household bill, and deleting a bill keeps payment transactions", () => {
    const owner = family(); const kid = addAdult(owner, "child");
    const acc = S.a.createAccount(owner, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 1_000_000, openingDate: "2026-01-01", visibility: "shared_details" });
    const id = S.b.createBill(owner, bill());
    expect(() => S.b.settle(kid, id, "2026-12-10", { type: "skip" })).toThrow(/permission/);
    S.b.settle(owner, id, "2026-12-10", { type: "record", accountId: acc, date: "2026-12-10", amountMinor: 245000 });
    S.b.deleteBill(owner, id);
    expect(S.db.db().prepare("SELECT COUNT(*) n FROM bill_occurrences WHERE bill_id=?").get(id).n).toBe(0);
    expect(S.db.db().prepare("SELECT COUNT(*) n FROM transactions WHERE household_id=? AND description='Electricity'").get(owner.household.id).n).toBe(1);
  });
});

describe("money coming in", () => {
  it("matches a deposit, records income, and stays out of the amount due", () => {
    const ctx = family();
    const acc = S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-01-01", visibility: "private" });
    const sal = S.b.createBill(ctx, bill({ name: "Salary", direction: "in", amountMinor: 9_500_000, startDate: "2026-12-14", accountId: acc }));
    const dep = S.t.createTransaction(ctx, { accountId: acc, kind: "income", amountMinor: 9_500_000, date: "2026-12-14", description: "ACME SALARY", scope: "personal" });
    const spend = S.t.createTransaction(ctx, { accountId: acc, kind: "expense", amountMinor: 9_500_000, date: "2026-12-14", description: "Decoy", scope: "personal" });
    const o = S.b.occurrences(ctx, "2026-12-01", "2026-12-31", TODAY, { withMatches: true })[0];
    expect(o.matches.map((m: any) => m.txnId)).toEqual([dep]); // the same-sized expense is not a match
    expect(() => S.b.settle(ctx, sal, "2026-12-14", { type: "link", transactionId: spend })).toThrow(/cannot be linked/);
    expect(S.b.dueSummary(ctx, 14, TODAY).count).toBe(0); // income is not a bill to pay
    S.b.settle(ctx, sal, "2027-01-14", { type: "record", accountId: acc, date: "2027-01-14", amountMinor: 9_500_000 });
    expect(S.db.db().prepare("SELECT kind, amount_minor FROM transactions WHERE household_id=? AND description='Salary'").get(ctx.household.id)).toEqual({ kind: "income", amount_minor: 9_500_000 });
    expect(S.b.buildIcs(ctx, TODAY)).toContain("Salary expected");
  });
});

describe("summary and calendar file", () => {
  it("totals overdue and upcoming unsettled payments and flags estimates", () => {
    const ctx = family();
    S.b.createBill(ctx, bill({ name: "A", amountMinor: 100000, startDate: "2026-12-10" })); // overdue
    S.b.createBill(ctx, bill({ name: "B", amountMinor: 50000, estimate: true, startDate: "2026-12-20" })); // due in 5 days
    S.b.createBill(ctx, bill({ name: "C", amountMinor: 70000, startDate: "2027-02-01", frequency: "once" })); // far away
    const sum = S.b.dueSummary(ctx, 14, TODAY);
    expect(sum).toMatchObject({ totalMinor: 150000, count: 2, overdueCount: 1, hasEstimate: true });
    expect(sum.next.map((o: any) => o.bill.name)).toEqual(["A", "B"]);
  });
  it("builds a valid calendar file with reminders and escapes text", () => {
    const ctx = family();
    S.b.createBill(ctx, bill({ name: "Rent, flat; 2", remindDays: 5, startDate: "2026-12-20" }));
    const ics = S.b.buildIcs(ctx, TODAY, new Date("2026-12-15T10:00:00Z"));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261220");
    expect(ics).toContain("TRIGGER:-P5D");
    expect(ics).toContain("Rent\\, flat\; 2 due");
    expect(ics).toContain("DTSTAMP:20261215T100000Z");
    expect(ics.split("\r\n").every((l: string) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
});
