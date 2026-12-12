import { describe, it, expect } from "vitest";
import { parseMoney, formatMoney, allocate } from "@/domain/money";
import { periodFor, shiftPeriod, addDays, todayIn, customPeriod, isValidISODate } from "@/domain/dates";
import { accessLevel } from "@/domain/visibility";
import { summarizeFlow, spendByCategory } from "@/domain/cashflow";
import { findPossibleDuplicates, looksLikeTransfer } from "@/domain/duplicates";

describe("money", () => {
  it("parses common inputs into minor units", () => {
    expect(parseMoney("1,234.50", "INR")).toBe(123450);
    expect(parseMoney("₹ 1,23,456", "INR")).toBe(12345600);
    expect(parseMoney("12,5", "EUR")).toBe(1250);
    expect(parseMoney("-40", "USD")).toBe(-4000);
    expect(parseMoney("(40.25)", "USD")).toBe(-4025);
    expect(parseMoney("1,000", "JPY")).toBe(1000);
    expect(parseMoney("0.07", "USD")).toBe(7);
  });
  it("rejects unusable input", () => {
    expect(parseMoney("", "INR")).toBeNull();
    expect(parseMoney("abc", "INR")).toBeNull();
    expect(parseMoney("1,2345", "INR")).toBeNull();
  });
  it("formats without float drift", () => {
    expect(formatMoney(123450, "INR", "en-IN")).toContain("1,234.50");
    expect(formatMoney(-5, "USD", "en-US")).toBe("-$0.05");
  });
  it("allocates exactly", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(-100, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(-100);
  });
});

describe("dates and periods", () => {
  it("builds calendar periods", () => {
    expect(periodFor("month", "2026-02-10")).toMatchObject({ start: "2026-02-01", end: "2026-02-28" });
    expect(periodFor("month", "2028-02-10").end).toBe("2028-02-29");
    expect(periodFor("quarter", "2026-05-01")).toMatchObject({ start: "2026-04-01", end: "2026-06-30" });
    expect(periodFor("half", "2026-08-01")).toMatchObject({ start: "2026-07-01", end: "2026-12-31" });
    expect(periodFor("year", "2026-08-01")).toMatchObject({ start: "2026-01-01", end: "2026-12-31" });
    expect(periodFor("week", "2026-12-12", 1)).toMatchObject({ start: "2026-12-07", end: "2026-12-13" });
  });
  it("shifts periods across year boundaries", () => {
    expect(shiftPeriod(periodFor("month", "2026-01-15"), -1)).toMatchObject({ start: "2025-12-01", end: "2025-12-31" });
    expect(shiftPeriod(periodFor("quarter", "2026-11-15"), 1)).toMatchObject({ start: "2027-01-01" });
  });
  it("validates dates and custom ranges", () => {
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(customPeriod("2026-03-02", "2026-03-01")).toBeNull();
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("uses the household time zone for today", () => {
    const t = new Date("2026-12-12T20:00:00Z");
    expect(todayIn("Asia/Kolkata", t)).toBe("2026-12-13");
    expect(todayIn("America/New_York", t)).toBe("2026-12-12");
  });
});

describe("visibility", () => {
  const base = { viewerMemberId: "b", viewerRole: "adult" as const, ownerMemberId: "a" };
  it("owner always has owner access", () => {
    expect(accessLevel({ ...base, viewerMemberId: "a", visibility: "private" })).toBe("owner");
  });
  it("private is invisible, even to the household owner role", () => {
    expect(accessLevel({ ...base, viewerRole: "owner", visibility: "private" })).toBe("none");
    expect(accessLevel({ ...base, visibility: "private", grant: "edit" })).toBe("none");
  });
  it("totals only and selected people", () => {
    expect(accessLevel({ ...base, visibility: "totals_only" })).toBe("totals");
    expect(accessLevel({ ...base, visibility: "selected_details" })).toBe("totals");
    expect(accessLevel({ ...base, visibility: "selected_details", grant: "details" })).toBe("details");
  });
  it("shared details gives details; children are capped to totals unless granted", () => {
    expect(accessLevel({ ...base, visibility: "shared_details" })).toBe("details");
    expect(accessLevel({ ...base, viewerRole: "child", visibility: "shared_details" })).toBe("totals");
    expect(accessLevel({ ...base, viewerRole: "teen", visibility: "shared_details" })).toBe("details");
    expect(accessLevel({ ...base, viewerRole: "child", visibility: "shared_details", grant: "details" })).toBe("details");
  });
});

describe("cash flow", () => {
  const t = (amount_minor: number, kind: any, category_id: string | null = null) => ({ amount_minor, kind, date: "2026-12-01", currency: "INR", category_id });
  it("ignores own-account transfers and loans", () => {
    const f = summarizeFlow([t(100000, "income"), t(-30000, "expense"), t(-50000, "transfer"), t(50000, "transfer"), t(-20000, "lend")]);
    expect(f).toMatchObject({ in_minor: 100000, out_minor: 30000, net_minor: 70000 });
  });
  it("nets refunds against spending, not as income", () => {
    const f = summarizeFlow([t(-30000, "expense"), t(10000, "refund")]);
    expect(f).toMatchObject({ in_minor: 0, out_minor: 20000 });
    expect(spendByCategory([t(-30000, "expense", "x"), t(10000, "refund", "x")]).get("x")).toBe(20000);
  });
});

describe("duplicates and transfers", () => {
  const e = { id: "1", account_id: "a", amount_minor: -25000, date: "2026-12-01", description: "Big Bazaar" };
  it("warns on same account, amount, near date, similar text", () => {
    expect(findPossibleDuplicates({ account_id: "a", amount_minor: -25000, date: "2026-12-02", description: "big bazaar " }, [e])).toHaveLength(1);
    expect(findPossibleDuplicates({ account_id: "a", amount_minor: -25000, date: "2026-12-09", description: "big bazaar" }, [e])).toHaveLength(0);
    expect(findPossibleDuplicates({ account_id: "a", amount_minor: -25000, date: "2026-12-01", description: "Pharmacy" }, [e])).toHaveLength(0);
  });
  it("suggests transfers only across accounts with opposite amounts", () => {
    expect(looksLikeTransfer(e, { ...e, id: "2", account_id: "b", amount_minor: 25000, date: "2026-12-02" })).toBe(true);
    expect(looksLikeTransfer(e, { ...e, id: "3", amount_minor: 25000 })).toBe(false);
  });
});
