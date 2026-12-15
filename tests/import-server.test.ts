import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";

process.env.DATABASE_PATH = ":memory:";
let S: any, ctx: any, acct: string, other: any;
const enc = (s: string) => new TextEncoder().encode(s);
const CSV = `Txn Date,Description,Debit,Credit,Balance
01/12/2026,UPI/Grocer,450.00,,99550.00
02/12/2026,SALARY ACME LTD,,50000.00,149550.00
02/12/2026,Tea,20.00,,149530.00
02/12/2026,Tea,20.00,,149510.00
`;

beforeAll(async () => {
  S = { auth: await import("@/server/auth"), h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), i: await import("@/server/imports"), c: await import("@/server/context") };
  const u = S.auth.createUser("imp@example.com", "Imp", "a-long-password-1");
  S.h.createHousehold(u, "Imp", { name: "I", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  ctx = S.c.contextForUser({ id: u, display_name: "Imp", email: "" });
  acct = S.a.createAccount(ctx, { name: "Main", kind: "bank", currency: "INR", openingBalanceMinor: 100000, openingDate: "2026-11-30" });
  const u2 = S.auth.createUser("imp2@example.com", "Other", "a-long-password-1");
  S.h.createHousehold(u2, "Other", { name: "O", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  other = S.c.contextForUser({ id: u2, display_name: "Other", email: "" });
});

describe("statement import", () => {
  it("stages, reviews and commits only what the person includes, then refuses a second commit", async () => {
    const id = await S.i.stageImport(ctx, acct, "stmt.csv", enc(CSV));
    const r = S.i.getReview(ctx, id);
    expect(r.rows).toHaveLength(4);
    expect(r.counts.new).toBe(4);
    expect(r.parse.balanceCheck.mismatches).toBe(0);
    const res = S.i.commitImport(ctx, id, { include: new Set(r.rows.slice(0, 3).map((x: any) => x.index)), categories: new Map(), updateBalance: false });
    expect(res.added).toBe(3);
    expect(() => S.i.commitImport(ctx, id, { include: new Set(), categories: new Map(), updateBalance: false })).toThrow(/already/);
    expect(S.t.listTransactions(ctx, { accountId: acct }).every((t: any) => t.source === "imported")).toBe(true);
  });
  it("re-uploading the same file adds nothing new except the row that was left out", async () => {
    const id = await S.i.stageImport(ctx, acct, "stmt-again.csv", enc(CSV));
    const r = S.i.getReview(ctx, id);
    expect(r.counts.already).toBe(3);
    expect(r.counts.new).toBe(1);
    const res = S.i.commitImport(ctx, id, { include: new Set(r.rows.map((x: any) => x.index)), categories: new Map(), updateBalance: false });
    expect(res.added).toBe(1);
    expect(S.t.listTransactions(ctx, { accountId: acct })).toHaveLength(4); // two identical "Tea" rows both kept
  });
  it("remembers the confirmed column mapping for the next statement", async () => {
    const id = await S.i.stageImport(ctx, acct, "x.csv", enc(CSV));
    const r = S.i.getReview(ctx, id);
    S.i.saveSettings(ctx, id, { ...r.settings, dateFormat: "mdy" });
    const id2 = await S.i.stageImport(ctx, acct, "y.csv", enc(CSV));
    expect(S.i.getReview(ctx, id2).settings.dateFormat).toBe("mdy");
  });
  it("flags rows that look like entries typed by hand, and can update the balance to the statement's closing balance", async () => {
    const a2 = S.a.createAccount(ctx, { name: "Second", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-11-30" });
    S.t.createTransaction(ctx, { accountId: a2, kind: "expense", amountMinor: 45000, date: "2026-12-01", description: "groceries", scope: "shared" });
    const id = await S.i.stageImport(ctx, a2, "m.csv", enc(CSV));
    const r = S.i.getReview(ctx, id);
    expect(r.rows[0].state).toBe("maybe_manual");
    S.i.commitImport(ctx, id, { include: new Set(r.rows.map((x: any) => x.index)), categories: new Map(), updateBalance: true });
    expect(S.a.getAccount(ctx, a2).balance_minor).toBe(14951000);
  });
  it("undo removes exactly that import's rows", async () => {
    const a3 = S.a.createAccount(ctx, { name: "Third", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-11-30" });
    const id = await S.i.stageImport(ctx, a3, "u.csv", enc(CSV));
    const r = S.i.getReview(ctx, id);
    S.i.commitImport(ctx, id, { include: new Set(r.rows.map((x: any) => x.index)), categories: new Map(), updateBalance: false });
    expect(S.i.undoImport(ctx, id)).toBe(4);
    expect(S.t.listTransactions(ctx, { accountId: a3 })).toHaveLength(0);
  });
  it("reads an .xlsx workbook", async () => {
    const id = await S.i.stageImport(ctx, S.a.createAccount(ctx, { name: "X", kind: "bank", currency: "INR", openingBalanceMinor: 0, openingDate: "2026-11-30" }), "s.xlsx", new Uint8Array(fs.readFileSync("tests/fixtures/synthetic.xlsx")));
    const r = S.i.getReview(ctx, id);
    expect(r.rows.map((x: any) => [x.date, x.amountMinor])).toEqual([["2026-12-01", -45000], ["2026-12-02", 5000000]]);
  });
  it("reads a PDF statement, needs the confirmation box, and rejects a fake or unreadable PDF", async () => {
    const pdfAcct = S.a.createAccount(ctx, { name: "PDF", kind: "bank", currency: "INR", openingBalanceMinor: 5_000_000, openingDate: "2026-02-01" });
    const id = await S.i.stageImport(ctx, pdfAcct, "march.pdf", new Uint8Array(fs.readFileSync("tests/fixtures/fictional-statement-A.pdf")));
    const r = S.i.getReview(ctx, id);
    expect(r.fromPdf).toBe(true); expect(r.rows).toHaveLength(44); expect(r.counts.problems).toBe(0); expect(r.parse.balanceCheck.mismatches).toBe(0);
    const all = new Set(r.rows.map((x: any) => x.index));
    expect(() => S.i.commitImport(ctx, id, { include: all, categories: new Map(), updateBalance: false })).toThrow(/compared/);
    expect(S.t.listTransactions(ctx, { accountId: pdfAcct })).toHaveLength(0);
    const res = S.i.commitImport(ctx, id, { include: all, categories: new Map(), updateBalance: false, checkedAgainstStatement: true });
    expect(res.added).toBe(44);
    // the same file again is recognised as already imported
    const again = S.i.getReview(ctx, await S.i.stageImport(ctx, pdfAcct, "march-again.pdf", new Uint8Array(fs.readFileSync("tests/fixtures/fictional-statement-A.pdf"))));
    expect(again.counts.already).toBe(44);
    await expect(S.i.stageImport(ctx, pdfAcct, "fake.pdf", enc("%PDF-1.4 not really"))).rejects.toThrow(/could not open|damaged/i);
    await expect(S.i.stageImport(ctx, pdfAcct, "x.pdf", enc("just text"))).rejects.toThrow(/not a PDF/);
  });
  it("gives clear messages for legacy .xls files", async () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
    await expect(S.i.stageImport(ctx, acct, "s.xls", ole)).rejects.toThrow(/\.xlsx/);
    await expect(S.i.stageImport(ctx, acct, "e.csv", enc(""))).rejects.toThrow(/empty/);
  });
  it("another household cannot see or commit a staged import", async () => {
    const id = await S.i.stageImport(ctx, acct, "p.csv", enc(CSV));
    expect(() => S.i.getReview(other, id)).toThrow(/not found/);
    expect(() => S.i.commitImport(other, id, { include: new Set(), categories: new Map(), updateBalance: false })).toThrow();
  });
});
