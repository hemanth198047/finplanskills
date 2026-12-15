import { describe, it, expect } from "vitest";
import { goalProgress, monthsLeft, nextCycleDate, emergencyCoverage } from "@/domain/goals";

describe("dates", () => {
  it("rolls repeating funds forward, clamping to month end", () => {
    expect(nextCycleDate("2026-12-15", "yearly")).toBe("2027-12-15");
    expect(nextCycleDate("2028-02-29", "yearly")).toBe("2029-02-28");
    expect(nextCycleDate("2026-08-31", "quarterly")).toBe("2026-11-30");
    expect(nextCycleDate("2026-08-31", "half_yearly")).toBe("2027-02-28");
    expect(nextCycleDate("2026-08-31", "none")).toBeNull();
  });
  it("counts months left upwards and never below 1 while the date is ahead", () => {
    expect(monthsLeft("2026-12-15", "2026-12-16")).toBe(1);
    expect(monthsLeft("2026-12-15", "2027-03-15")).toBe(3);
    expect(monthsLeft("2026-12-15", "2027-03-20")).toBe(4);
    expect(monthsLeft("2026-12-15", "2026-12-15")).toBe(0);
    expect(monthsLeft("2026-12-15", "2026-01-01")).toBe(0);
  });
});

describe("goalProgress", () => {
  const base = { targetMinor: 1_200_000, savedMinor: 0, startDate: "2026-06-15", targetDate: "2027-06-15", today: "2026-12-15", last90NetMinor: 0 };
  it("computes remaining, monthly need and the steady-line position", () => {
    const g = goalProgress({ ...base, savedMinor: 300_000 });
    expect(g).toMatchObject({ remainingMinor: 900_000, percent: 25, done: false, monthsLeft: 6, monthlyNeededMinor: 150_000 });
    expect(g.expectedByNowMinor).toBe(Math.round(1_200_000 * (183 / 365)));
  });
  it("rounds the monthly need up so the goal is not missed by a rupee", () => {
    expect(goalProgress({ ...base, targetMinor: 1_000_001, savedMinor: 0 }).monthlyNeededMinor).toBe(Math.ceil(1_000_001 / 6));
  });
  it("classifies pace against the steady line", () => {
    const expected = Math.round(1_200_000 * (183 / 365)); // 601,644
    expect(goalProgress({ ...base, savedMinor: Math.ceil(expected * 1.15) }).state).toBe("ahead");
    expect(goalProgress({ ...base, savedMinor: expected }).state).toBe("on_track");
    expect(goalProgress({ ...base, savedMinor: Math.floor(expected * 0.85) }).state).toBe("a_little_behind");
    expect(goalProgress({ ...base, savedMinor: Math.floor(expected * 0.5) }).state).toBe("behind");
  });
  it("handles done, overdue, no date and overshoot", () => {
    expect(goalProgress({ ...base, savedMinor: 1_300_000 })).toMatchObject({ done: true, state: "done", percent: 100, remainingMinor: 0, monthlyNeededMinor: null });
    expect(goalProgress({ ...base, today: "2027-07-01", savedMinor: 100 }).state).toBe("overdue");
    const nd = goalProgress({ ...base, targetDate: null, savedMinor: 100 });
    expect(nd).toMatchObject({ state: "no_date", monthlyNeededMinor: null, monthsLeft: null });
  });
  it("projects completion from the recent pace, and says nothing without one", () => {
    // 90 days net 270,000 => about 91,313 a month
    const g = goalProgress({ ...base, savedMinor: 300_000, last90NetMinor: 270_000 });
    expect(g.recentMonthlyMinor).toBe(Math.round((270_000 / 90) * 30.4375));
    expect(g.projectedDate).toBe("2027-10-11"); // 900,000 / 91,313 a month is about 9.86 months, so 300 days
    expect(goalProgress({ ...base, savedMinor: 300_000, last90NetMinor: 0 }).projectedDate).toBeNull();
    expect(goalProgress({ ...base, savedMinor: 300_000, last90NetMinor: -50_000 }).recentMonthlyMinor).toBe(0);
  });
  it("a goal that started today expects nothing yet", () => {
    expect(goalProgress({ ...base, startDate: "2026-12-15", savedMinor: 0 }).expectedByNowMinor).toBe(0);
    expect(goalProgress({ ...base, startDate: "2026-12-15", savedMinor: 0 }).state).toBe("on_track");
  });
});

describe("emergencyCoverage", () => {
  it("reports months covered, rounded down, and the gap to the target", () => {
    expect(emergencyCoverage(2_550_000, 500_000, 6)).toEqual({ months: 5.1, targetMonths: 6, targetMinor: 3_000_000, gapMinor: 450_000, state: "building" });
    expect(emergencyCoverage(1_999_999, 1_000_000, 3).months).toBe(1.9); // never rounds up
    expect(emergencyCoverage(3_000_000, 500_000, 6)).toMatchObject({ state: "reached", gapMinor: 0 });
    expect(emergencyCoverage(0, 500_000, 6)).toMatchObject({ months: 0, state: "none" });
  });
  it("does not invent a number without a spending figure", () => {
    expect(emergencyCoverage(1_000_000, null, 6)).toMatchObject({ months: null, state: "no_data", targetMinor: null });
    expect(emergencyCoverage(1_000_000, 0, 6).state).toBe("no_data");
  });
});
