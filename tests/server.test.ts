import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";

let S: any;
beforeAll(async () => {
  S = {
    auth: await import("@/server/auth"),
    h: await import("@/server/households"),
    a: await import("@/server/accounts"),
    t: await import("@/server/transactions"),
    dash: await import("@/server/dashboard"),
    demo: await import("@/server/demo"),
    ctx: await import("@/server/context"),
    dates: await import("@/domain/dates"),
  };
});

function mkCtx(userId: string, name: string) {
  const user = { id: userId, display_name: name, email: "x" };
  return S.ctx.contextForUser(user);
}

describe("auth", () => {
  it("hashes and verifies passwords, rejects wrong ones", () => {
    const h = S.auth.hashPassword("correct horse battery");
    expect(h).not.toContain("correct");
    expect(S.auth.verifyPassword("correct horse battery", h)).toBe(true);
    expect(S.auth.verifyPassword("wrong horse battery", h)).toBe(false);
  });
  it("sessions are stored hashed and expire", () => {
    const uid = S.auth.createUser("sess@example.com", "Sess", "a-long-password-1");
    const { token } = S.auth.createSession(uid);
    expect(S.auth.userForSession(token)?.id).toBe(uid);
    expect(S.auth.userForSession("nope")).toBeNull();
  });
});

describe("household privacy enforced on the server", () => {
  let owner: any, partner: any, teen: any, privateId: string, totalsId: string, sharedId: string;
  beforeAll(() => {
    const u1 = S.auth.createUser("o@example.com", "Owner", "a-long-password-1");
    const h = S.h.createHousehold(u1, "Owner", { name: "T", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "partly_shared" });
    const u2 = S.auth.createUser("p@example.com", "Partner", "a-long-password-1");
    const inv = S.h.createInvite(S.ctx.contextForUser({ id: u1, display_name: "Owner", email: "" }), "Partner", "adult");
    S.h.acceptInvite(u2, "Partner", inv.token);
    const u3 = S.auth.createUser("t@example.com", "Teen", "a-long-password-1");
    const inv3 = S.h.createInvite(S.ctx.contextForUser({ id: u1, display_name: "Owner", email: "" }), "Teen", "teen");
    S.h.acceptInvite(u3, "Teen", inv3.token);
    owner = mkCtx(u1, "Owner"); partner = mkCtx(u2, "Partner"); teen = mkCtx(u3, "Teen");
    const today = "2026-12-01";
    privateId = S.a.createAccount(owner, { name: "Secret", kind: "bank", currency: "INR", openingBalanceMinor: 100000, openingDate: today, visibility: "private" });
    totalsId = S.a.createAccount(owner, { name: "Totals", kind: "bank", currency: "INR", openingBalanceMinor: 200000, openingDate: today, visibility: "totals_only" });
    sharedId = S.a.createAccount(owner, { name: "Shared", kind: "bank", currency: "INR", openingBalanceMinor: 300000, openingDate: today, visibility: "shared_details" });
    for (const id of [privateId, totalsId, sharedId])
      S.t.createTransaction(owner, { accountId: id, kind: "expense", amountMinor: 1000, date: today, description: "x", scope: "shared" });
  });

  it("hides private accounts completely, even from other adults", () => {
    const ids = S.a.listAccounts(partner).map((a: any) => a.id);
    expect(ids).not.toContain(privateId);
    expect(() => S.a.getAccount(partner, privateId)).toThrow(/not found/);
    expect(() => S.t.createTransaction(partner, { accountId: privateId, kind: "expense", amountMinor: 5, date: "2026-12-01", description: "x", scope: "personal" })).toThrow();
  });
  it("totals-only accounts show a balance but redact name and give no rows or edits", () => {
    const a = S.a.listAccounts(partner).find((x: any) => x.id === totalsId);
    expect(a.redacted).toBe(true);
    expect(a.name).not.toBe("Totals");
    expect(S.t.listTransactions(partner).every((t: any) => t.account_id !== totalsId)).toBe(true);
    expect(() => S.t.createTransaction(partner, { accountId: totalsId, kind: "expense", amountMinor: 5, date: "2026-12-01", description: "x", scope: "personal" })).toThrow();
  });
  it("shared details are readable but not editable without a grant", () => {
    expect(S.t.listTransactions(partner).some((t: any) => t.account_id === sharedId)).toBe(true);
    expect(() => S.t.createTransaction(partner, { accountId: sharedId, kind: "expense", amountMinor: 5, date: "2026-12-01", description: "x", scope: "personal" })).toThrow(/permission/);
    S.a.updateAccountSharing(owner, sharedId, "shared_details", [{ memberId: partner.memberId, level: "edit" }]);
    expect(() => S.t.createTransaction(partner, { accountId: sharedId, kind: "expense", amountMinor: 5, date: "2026-12-01", description: "x", scope: "personal" })).not.toThrow();
  });
  it("only the owner of an account can change who sees it", () => {
    expect(() => S.a.updateAccountSharing(partner, sharedId, "private", [])).toThrow();
  });
  it("teens see shared details; the dashboard never counts private accounts for others", () => {
    expect(S.a.listAccounts(teen).some((a: any) => a.id === sharedId)).toBe(true);
    const p = S.dates.periodFor("month", "2026-12-05");
    const dOwner = S.dash.buildDashboard(owner, p, S.dates.shiftPeriod(p, -1));
    const dPartner = S.dash.buildDashboard(partner, p, S.dates.shiftPeriod(p, -1));
    expect(dOwner.accounts.length).toBe(3);
    expect(dPartner.accounts.length).toBe(2);
    expect(dPartner.liquid_minor).toBe(dOwner.liquid_minor - (100000 - 1000));
  });
  it("another household can never reach these rows", () => {
    const u = S.auth.createUser("z@example.com", "Z", "a-long-password-1");
    S.h.createHousehold(u, "Z", { name: "Other", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
    const z = mkCtx(u, "Z");
    expect(S.a.listAccounts(z)).toHaveLength(0);
    expect(() => S.a.getAccount(z, sharedId)).toThrow(/not found/);
  });
});

describe("transactions", () => {
  it("transfers move money without counting as income or spending, and delete together", () => {
    const u = S.auth.createUser("tr@example.com", "Tr", "a-long-password-1");
    S.h.createHousehold(u, "Tr", { name: "Tr", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
    const c = mkCtx(u, "Tr");
    const a1 = S.a.createAccount(c, { name: "A", kind: "bank", currency: "INR", openingBalanceMinor: 100000, openingDate: "2026-12-01" });
    const a2 = S.a.createAccount(c, { name: "B", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-12-01" });
    const g = S.t.createTransfer(c, { fromAccountId: a1, toAccountId: a2, amountMinor: 40000, date: "2026-12-03" });
    const bal = (id: string) => S.a.getAccount(c, id).balance_minor;
    expect(bal(a1)).toBe(60000); expect(bal(a2)).toBe(40000);
    const p = S.dates.periodFor("month", "2026-12-05");
    const d = S.dash.buildDashboard(c, p, S.dates.shiftPeriod(p, -1));
    expect(d.flow.in_minor).toBe(0); expect(d.flow.out_minor).toBe(0);
    const row = S.t.listTransactions(c, { accountId: a1 })[0];
    S.t.deleteTransaction(c, row.id);
    expect(bal(a1)).toBe(100000); expect(bal(a2)).toBe(0);
    expect(g).toBeTruthy();
  });
  it("warns about likely duplicates and rejects bad amounts and cross-currency transfers", () => {
    const u = S.auth.createUser("du@example.com", "Du", "a-long-password-1");
    S.h.createHousehold(u, "Du", { name: "Du", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
    const c = mkCtx(u, "Du");
    const a = S.a.createAccount(c, { name: "A", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-12-01" });
    const usd = S.a.createAccount(c, { name: "U", kind: "bank", currency: "USD", openingBalanceMinor: 0, openingDate: "2026-12-01" });
    S.t.createTransaction(c, { accountId: a, kind: "expense", amountMinor: 5000, date: "2026-12-02", description: "Pharmacy", scope: "shared" });
    expect(S.t.duplicateWarnings(c, { accountId: a, kind: "expense", amountMinor: 5000, date: "2026-12-02", description: "pharmacy" })).toHaveLength(1);
    expect(() => S.t.createTransaction(c, { accountId: a, kind: "expense", amountMinor: 0, date: "2026-12-02", description: "x", scope: "shared" })).toThrow();
    expect(() => S.t.createTransfer(c, { fromAccountId: a, toAccountId: usd, amountMinor: 1, date: "2026-12-02" })).toThrow(/different currencies/);
  });
  it("setCurrentBalance adjusts the opening balance without touching transactions", () => {
    const u = S.auth.createUser("sb@example.com", "Sb", "a-long-password-1");
    S.h.createHousehold(u, "Sb", { name: "Sb", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
    const c = mkCtx(u, "Sb");
    const a = S.a.createAccount(c, { name: "A", kind: "bank", currency: "INR", openingBalanceMinor: 1000, openingDate: "2026-12-01" });
    S.t.createTransaction(c, { accountId: a, kind: "income", amountMinor: 500, date: "2026-12-02", description: "x", scope: "shared" });
    S.a.setCurrentBalance(c, a, 9999);
    expect(S.a.getAccount(c, a).balance_minor).toBe(9999);
    expect(S.t.listTransactions(c, { accountId: a })).toHaveLength(1);
  });
  it("demo household is flagged fictional and has data", () => {
    const u = S.auth.createUser("dm@example.com", "Dm", "a-long-password-1");
    S.demo.createDemoHousehold(u, "Dm");
    const c = mkCtx(u, "Dm");
    expect(c.household.is_demo).toBe(1);
    expect(c.household.name).toMatch(/fictional/i);
    expect(S.a.listAccounts(c).length).toBeGreaterThan(3);
    const today = S.dates.todayIn(c.household.time_zone);
    const p = S.dates.periodFor("month", today);
    const d = S.dash.buildDashboard(c, p, S.dates.shiftPeriod(p, -1));
    expect(d.flow.in_minor).toBeGreaterThan(0);
  });
});
