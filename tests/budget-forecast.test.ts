import { describe, it, expect } from "vitest";
import { budgetLine, shiftMonth, monthEnd, isMonth } from "@/domain/budget";
import { runScenario, explainShortfall, CAUTIOUS } from "@/domain/forecast";

describe("month helpers", () => {
  it("shifts across years and finds month ends", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-03", -15)).toBe("2024-12");
    expect(monthEnd("2028-02")).toBe("2028-02-29");
    expect(isMonth("2026-13")).toBe(false);
  });
});

describe("budgetLine", () => {
  const def = { amountMinor: 1_000_000, rollover: false, warnPercent: 80, startMonth: "2026-01" };
  const spent = (o: Record<string, number>) => new Map(Object.entries(o));
  it("classifies ok, near and over by the threshold", () => {
    expect(budgetLine(def, spent({ "2026-12": 700_000 }), "2026-12", "2027-01-05").state).toBe("ok");
    expect(budgetLine(def, spent({ "2026-12": 800_000 }), "2026-12", "2027-01-05").state).toBe("near");
    expect(budgetLine(def, spent({ "2026-12": 1_000_000 }), "2026-12", "2027-01-05").state).toBe("near"); // exactly on budget is not over
    const over = budgetLine(def, spent({ "2026-12": 1_200_000 }), "2026-12", "2027-01-05");
    expect(over).toMatchObject({ state: "over", remainingMinor: -200_000, percentUsed: 120 });
  });
  it("rolls unspent money forward, but not overspending", () => {
    const r = { ...def, rollover: true, startMonth: "2026-10" };
    const line = budgetLine(r, spent({ "2026-10": 600_000, "2026-11": 1_300_000, "2026-12": 500_000 }), "2026-12", "2027-01-05");
    // Oct leaves 400k; Nov: 400k + 1,000k - 1,300k = 100k; Dec available = 1,000k + 100k
    expect(line).toMatchObject({ carriedInMinor: 100_000, availableMinor: 1_100_000, remainingMinor: 600_000 });
    // an overspend wipes the carry but never becomes debt
    const l2 = budgetLine(r, spent({ "2026-10": 0, "2026-11": 9_000_000 }), "2026-12", "2027-01-05");
    expect(l2.carriedInMinor).toBe(0);
  });
  it("does not carry from before the start month, and treats net-refund months as zero spent", () => {
    const r = { ...def, rollover: true, startMonth: "2026-12" };
    expect(budgetLine(r, spent({ "2026-11": 0 }), "2026-12", "2027-01-05").carriedInMinor).toBe(0);
    expect(budgetLine(def, spent({ "2026-12": -50_000 }), "2026-12", "2027-01-05").spentMinor).toBe(0);
  });
  it("shows a pace only for the current month from day 7", () => {
    expect(budgetLine(def, spent({ "2026-12": 300_000 }), "2026-12", "2026-12-10").paceMinor).toBe(930_000); // 300k/10 * 31
    expect(budgetLine(def, spent({ "2026-12": 300_000 }), "2026-12", "2026-12-06").paceMinor).toBeNull();
    expect(budgetLine(def, spent({ "2026-11": 300_000 }), "2026-11", "2026-12-20").paceMinor).toBeNull();
  });
});

describe("forecast", () => {
  const base = { startDate: "2026-12-15", days: 30, startBalanceMinor: 5_000_000, dailySpendMinor: 100_000, keepMinor: 0, events: [] as any[] };
  it("applies daily spending and dated events, with overdue items on day 0", () => {
    const s = runScenario({ ...base, events: [
      { date: "2026-12-10", amountMinor: -200_000, label: "Overdue bill", estimate: false },
      { date: "2026-12-20", amountMinor: -1_000_000, label: "Rent", estimate: false },
      { date: "2027-01-01", amountMinor: 6_000_000, label: "Salary", estimate: false },
    ] }, "expected");
    expect(s.points[0]).toEqual({ date: "2026-12-15", balanceMinor: 4_800_000 });
    expect(s.points[5]).toEqual({ date: "2026-12-20", balanceMinor: 4_800_000 - 500_000 - 1_000_000 });
    expect(s.points).toHaveLength(31);
    expect(s.endMinor).toBe(4_800_000 - 30 * 100_000 - 1_000_000 + 6_000_000);
    expect(s.firstBelowZero).toBeNull();
  });
  it("the cautious run is never better than the expected run", () => {
    const events = [{ date: "2026-12-20", amountMinor: -400_000, label: "Electricity", estimate: true }, { date: "2026-12-25", amountMinor: 3_000_000, label: "Freelance", estimate: true }, { date: "2026-12-26", amountMinor: 500_000, label: "Rent received", estimate: false }];
    const e = runScenario({ ...base, events }, "expected"), c = runScenario({ ...base, events }, "cautious");
    expect(c.endMinor).toBeLessThan(e.endMinor);
    // day 10 is 25 Dec: ten days of spending, the estimated bill (+15%) and the estimated income (-15%) have all happened
    expect(c.points[10].balanceMinor).toBe(5_000_000 - 10 * Math.round(100_000 * CAUTIOUS.spend) - Math.round(400_000 * CAUTIOUS.estimatedBill) + Math.round(3_000_000 * CAUTIOUS.estimatedIncome));
  });
  it("finds the first shortfall and explains it", () => {
    const i = { ...base, startBalanceMinor: 1_000_000, dailySpendMinor: 50_000, events: [
      { date: "2026-12-18", amountMinor: -900_000, label: "Rent", estimate: false },
      { date: "2026-12-19", amountMinor: -300_000, label: "Car EMI", estimate: false },
      { date: "2027-01-02", amountMinor: 6_000_000, label: "Salary", estimate: false },
    ] };
    const s = runScenario(i, "expected");
    expect(s.firstBelowZero).toBe("2026-12-18");
    const sf = explainShortfall(i, s)!;
    expect(sf).toMatchObject({ date: "2026-12-18", kind: "zero", daysUntil: 3, billsMinor: 900_000, incomeMinor: 0, everydayMinor: 150_000 });
    expect(sf.nextIncomeAfter).toMatchObject({ label: "Salary", date: "2027-01-02" });
    expect(sf.lowestDate).toBe("2027-01-01");
    expect(sf.gapMinor).toBe(-s.lowest.balanceMinor);
    expect(sf.biggestBills[0].label).toBe("Rent");
  });
  it("reports dipping below a level to keep, and nothing when all is well", () => {
    const i = { ...base, startBalanceMinor: 2_000_000, dailySpendMinor: 0, keepMinor: 1_500_000, events: [{ date: "2026-12-20", amountMinor: -600_000, label: "Fees", estimate: false }] };
    const s = runScenario(i, "expected");
    expect(s.firstBelowZero).toBeNull();
    expect(explainShortfall(i, s)).toMatchObject({ kind: "keep", date: "2026-12-20", gapMinor: 100_000 });
    expect(explainShortfall({ ...i, keepMinor: 0 }, runScenario({ ...i, keepMinor: 0 }, "expected"))).toBeNull();
  });
});
