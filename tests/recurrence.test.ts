import { describe, it, expect } from "vitest";
import { dueDates, billStatus, matchCandidates } from "@/domain/recurrence";

describe("dueDates", () => {
  it("monthly on the 31st clamps to month end and recovers", () => {
    const d = dueDates({ frequency: "monthly", startDate: "2026-01-31" }, "2026-01-01", "2026-05-31");
    expect(d).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31"]);
  });
  it("handles leap years", () => {
    expect(dueDates({ frequency: "monthly", startDate: "2028-01-30" }, "2028-02-01", "2028-02-29")).toEqual(["2028-02-29"]);
    expect(dueDates({ frequency: "yearly", startDate: "2028-02-29" }, "2028-01-01", "2032-12-31")).toEqual(["2028-02-29", "2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });
  it("weekly, fortnightly and quarterly", () => {
    expect(dueDates({ frequency: "weekly", startDate: "2026-12-01" }, "2026-12-10", "2026-12-25")).toEqual(["2026-12-15", "2026-12-22"]);
    expect(dueDates({ frequency: "fortnightly", startDate: "2026-12-01" }, "2026-12-01", "2027-01-15")).toEqual(["2026-12-01", "2026-12-15", "2026-12-29", "2027-01-12"]);
    expect(dueDates({ frequency: "quarterly", startDate: "2026-01-15" }, "2026-01-01", "2026-12-31")).toEqual(["2026-01-15", "2026-04-15", "2026-07-15", "2026-10-15"]);
  });
  it("once appears only inside its window, and end date is inclusive", () => {
    expect(dueDates({ frequency: "once", startDate: "2026-12-20" }, "2026-12-01", "2026-12-31")).toEqual(["2026-12-20"]);
    expect(dueDates({ frequency: "once", startDate: "2026-12-20" }, "2026-12-21", "2026-12-31")).toEqual([]);
    expect(dueDates({ frequency: "monthly", startDate: "2026-01-05", endDate: "2026-03-05" }, "2026-01-01", "2026-12-31")).toEqual(["2026-01-05", "2026-02-05", "2026-03-05"]);
  });
  it("does not list dates before the start, and skips ahead correctly for old bills", () => {
    expect(dueDates({ frequency: "monthly", startDate: "2026-06-10" }, "2026-01-01", "2026-07-31")).toEqual(["2026-06-10", "2026-07-10"]);
    expect(dueDates({ frequency: "monthly", startDate: "2020-01-10" }, "2026-12-01", "2026-12-31")).toEqual(["2026-12-10"]);
    expect(dueDates({ frequency: "weekly", startDate: "2020-01-01" }, "2026-12-14", "2026-12-20")).toHaveLength(1);
  });
  it("skipping ahead never misses a date, for every frequency and many starts", () => {
    for (const frequency of ["weekly", "fortnightly", "monthly", "quarterly", "yearly"] as const) {
      for (const startDate of ["2019-01-31", "2020-02-29", "2021-07-15", "2024-12-01"]) {
        const all = dueDates({ frequency, startDate }, startDate, "2030-12-31");
        for (const from of ["2025-03-01", "2026-12-15", "2028-02-29"]) {
          const to = "2029-06-30";
          expect(dueDates({ frequency, startDate }, from, to)).toEqual(all.filter((d) => d >= from && d <= to));
        }
      }
    }
  });
  it("empty for a backwards range", () => { expect(dueDates({ frequency: "monthly", startDate: "2026-01-01" }, "2026-02-01", "2026-01-01")).toEqual([]); });
});

describe("billStatus", () => {
  it("classifies by distance to today", () => {
    expect(billStatus("2026-12-10", "2026-12-15", 3)).toBe("overdue");
    expect(billStatus("2026-12-15", "2026-12-15", 3)).toBe("due_today");
    expect(billStatus("2026-12-18", "2026-12-15", 3)).toBe("due_soon");
    expect(billStatus("2026-12-19", "2026-12-15", 3)).toBe("upcoming");
    expect(billStatus("2026-12-10", "2026-12-15", 3, "paid")).toBe("paid");
  });
});

describe("matchCandidates", () => {
  const bill = { name: "Electricity BESCOM", dueDate: "2026-12-10", amountMinor: 245000, estimate: false, accountId: null };
  const t = (id: string, date: string, amt: number, description = "", accountId = "a1") => ({ id, accountId, date, amountMinor: amt, description });
  it("suggests close, recent, same-amount payments with reasons, best first", () => {
    const r = matchCandidates(bill, [t("far", "2026-12-25", -245000), t("exact", "2026-12-11", -245000, "BESCOM ELECTRICITY"), t("near", "2026-12-09", -246000)]);
    expect(r.map((x) => x.txnId)).toEqual(["exact", "near"]);
    expect(r[0].reasons).toEqual(expect.arrayContaining(["Same amount", "1 day after the due date"]));
    expect(r[0].reasons.join()).toMatch(/mentions/);
  });
  it("ignores money in, wrong amounts and the wrong account", () => {
    expect(matchCandidates(bill, [t("in", "2026-12-10", 245000), t("wrong", "2026-12-10", -100000)])).toEqual([]);
    expect(matchCandidates({ ...bill, accountId: "a2" }, [t("x", "2026-12-10", -245000, "", "a1")])).toEqual([]);
  });
  it("for money coming in, only deposits qualify", () => {
    const inBill = { ...bill, direction: "in" as const };
    expect(matchCandidates(inBill, [t("dep", "2026-12-10", 245000), t("out", "2026-12-10", -245000)]).map((x) => x.txnId)).toEqual(["dep"]);
  });
  it("is more forgiving for estimates", () => {
    expect(matchCandidates({ ...bill, estimate: true }, [t("e", "2026-12-10", -280000)]).map((x) => x.txnId)).toEqual(["e"]);
    expect(matchCandidates(bill, [t("e", "2026-12-10", -280000)])).toEqual([]);
  });
});
