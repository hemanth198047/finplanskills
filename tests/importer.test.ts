import { describe, it, expect } from "vitest";
import { parseDelimited, detectDelimiter, parseDate, parseAmountCell, guessSettings, applySettings, fingerprintKeys } from "@/domain/importer";

// All sample text below is synthetic and bank-agnostic, written for these tests.
const SEPARATE = `Account Statement for XXXXXX1234
Period: 01/12/2026 to 10/12/2026

Txn Date,Value Date,Description,Ref No,Debit,Credit,Balance
01/12/2026,01/12/2026,"UPI/Grocer, Main Road",R1,450.00,,"99,550.00"
02/12/2026,02/12/2026,SALARY ACME LTD,R2,,"50,000.00","1,49,550.00"
02/12/2026,02/12/2026,UPI/Cafe,R3,"1,200.50",,"1,48,349.50"
TOTAL,,,,1650.50,50000.00,
`;

describe("delimited parsing", () => {
  it("handles quotes, commas in fields and preamble rows", () => {
    const g = parseDelimited(SEPARATE);
    expect(g.some((r) => r[2] === "UPI/Grocer, Main Road")).toBe(true);
    expect(detectDelimiter(SEPARATE)).toBe(",");
    expect(detectDelimiter("a\tb\tc\n1\t2\t3")).toBe("\t");
  });
  it("handles newlines inside quoted cells and BOM", () => {
    const g = parseDelimited('﻿a,b\n"x\ny",z\n');
    expect(g).toEqual([["a", "b"], ["x\ny", "z"]]);
  });
});

describe("dates and amounts", () => {
  it("reads common Indian date styles", () => {
    expect(parseDate("01/12/2026")).toBe("2026-12-01");
    expect(parseDate("1-Dec-2026")).toBe("2026-12-01");
    expect(parseDate("01 Dec 26")).toBe("2026-12-01");
    expect(parseDate("2026-12-01 10:22:11")).toBe("2026-12-01");
    expect(parseDate("01.12.2026")).toBe("2026-12-01");
    expect(parseDate("12/31/2026", "mdy")).toBe("2026-12-31");
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("hello")).toBeNull();
  });
  it("reads Dr/Cr suffixes, brackets and symbols", () => {
    expect(parseAmountCell("1,234.50 Dr", "INR")).toEqual({ minor: 123450, marker: "dr" });
    expect(parseAmountCell("500.00 CR", "INR")).toEqual({ minor: 50000, marker: "cr" });
    expect(parseAmountCell("₹ 1,23,456.00", "INR").minor).toBe(12345600);
    expect(parseAmountCell("(75.00)", "INR").minor).toBe(-7500);
    expect(parseAmountCell("", "INR").minor).toBeNull();
  });
});

describe("separate debit/credit statement", () => {
  const grid = parseDelimited(SEPARATE);
  const s = guessSettings(grid)!;
  it("detects the header row and columns", () => {
    expect(grid[s.headerRow][0]).toBe("Txn Date");
    expect(grid[s.headerRow][s.dateCol]).toBe("Txn Date");
    expect(grid[s.headerRow][s.descCol]).toBe("Description");
    expect(grid[s.headerRow][s.debitCol]).toBe("Debit");
    expect(grid[s.headerRow][s.creditCol]).toBe("Credit");
    expect(grid[s.headerRow][s.balanceCol]).toBe("Balance");
  });
  it("parses signed amounts, skips totals and checks the running balance", () => {
    const r = applySettings(grid, s, "INR");
    expect(r.rows.map((x) => x.amountMinor)).toEqual([-45000, 5000000, -120050]);
    expect(r.skipped).toBe(1);
    expect(r.balanceCheck).toEqual({ checked: 2, mismatches: 0 });
    expect(r.closingBalanceMinor).toBe(14834950);
    expect(r.closingBalanceDate).toBe("2026-12-02");
  });
  it("flags a wrong sign through the balance check", () => {
    const r = applySettings(grid, { ...s, debitCol: s.creditCol, creditCol: s.debitCol }, "INR");
    expect(r.balanceCheck!.mismatches).toBeGreaterThan(0);
  });
});

describe("single amount column and newest-first files", () => {
  const CARD = `Date,Transaction Details,Amount
05/12/2026,Online shop,"2,500.00"
04/12/2026,Payment received,"10,000.00 CR"
03/12/2026,Fuel,900.00
`;
  it("treats plain numbers as money out when told so, and Cr as money in", () => {
    const g = parseDelimited(CARD);
    const s = { ...guessSettings(g)!, positiveMeans: "out" as const };
    const r = applySettings(g, s, "INR");
    expect(r.rows.map((x) => x.amountMinor)).toEqual([-250000, 1000000, -90000]);
  });
  it("uses a type column", () => {
    const g = parseDelimited("Date,Narration,Amount,Dr/Cr\n01/12/2026,A,100.00,DR\n02/12/2026,B,50.00,CR\n");
    const r = applySettings(g, guessSettings(g)!, "INR");
    expect(r.rows.map((x) => x.amountMinor)).toEqual([-10000, 5000]);
  });
  it("validates balances in descending order too", () => {
    const g = parseDelimited("Date,Description,Debit,Credit,Balance\n03/12/2026,C,,50.00,150.00\n02/12/2026,B,20.00,,100.00\n01/12/2026,A,,120.00,120.00\n");
    const r = applySettings(g, guessSettings(g)!, "INR");
    expect(r.balanceCheck).toEqual({ checked: 2, mismatches: 0 });
    expect(r.closingBalanceMinor).toBe(15000);
    expect(r.closingBalanceDate).toBe("2026-12-03");
  });
});

describe("fingerprints", () => {
  const rows = [
    { date: "2026-12-01", amountMinor: -500, description: "Tea" },
    { date: "2026-12-01", amountMinor: -500, description: "tea " },
    { date: "2026-12-02", amountMinor: -500, description: "Tea" },
  ];
  it("keeps identical same-day rows distinct but stable across re-uploads", () => {
    const a = fingerprintKeys("acc", rows);
    const b = fingerprintKeys("acc", rows);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(3);
    expect(fingerprintKeys("other", rows)[0]).not.toBe(a[0]);
  });
  it("gives no key to unreadable rows", () => {
    expect(fingerprintKeys("acc", [{ date: null, amountMinor: null, description: "x" }])).toEqual([null]);
  });
});
