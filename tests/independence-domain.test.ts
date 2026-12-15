import { describe, it, expect } from "vitest";
import { fiTarget, monthsToTarget, scenarios, rangeLabel, validate, type Assumptions } from "@/domain/independence";

const A: Assumptions = { annualSpendMinor: 60_000_000, currentMinor: 100_000_000, monthlySavingMinor: 5_000_000, returnLowBp: 200, returnHighBp: 600, withdrawalLowBp: 300, withdrawalHighBp: 400 };

describe("fiTarget", () => {
  it("is 25 times spending at 4% and 33.3 times at 3%", () => {
    expect(fiTarget(60_000_000, 400)).toBe(1_500_000_000);
    expect(fiTarget(60_000_000, 300)).toBe(2_000_000_000);
  });
});
describe("monthsToTarget", () => {
  it("is zero when already there and null when saving nothing at zero return", () => {
    expect(monthsToTarget(10, 0, 10, 500)).toBe(0);
    expect(monthsToTarget(100, 0, 1000, 0)).toBeNull();
  });
  it("with zero return it is plain division, rounded up", () => {
    expect(monthsToTarget(0, 1000, 10_000, 0)).toBe(10);
    expect(monthsToTarget(500, 1000, 10_000, 0)).toBe(10); // 500 + 9*1000 = 9500 < 10000, 10th month 10500
  });
  it("a higher return is never slower, and more saving is never slower", () => {
    const t = 1_500_000_000;
    const a = monthsToTarget(100_000_000, 5_000_000, t, 200)!, b = monthsToTarget(100_000_000, 5_000_000, t, 600)!, c = monthsToTarget(100_000_000, 8_000_000, t, 200)!;
    expect(b).toBeLessThan(a); expect(c).toBeLessThan(a);
  });
  it("gives up after 80 years", () => { expect(monthsToTarget(0, 1, 1_000_000_000_000, 100)).toBeNull(); });
});
describe("scenarios", () => {
  it("returns three ordered scenarios and a range, never a single answer", () => {
    const r = scenarios(A);
    const [c, m, o] = r.scenarios;
    expect([c.name, m.name, o.name]).toEqual(["cautious", "middle", "optimistic"]);
    expect(o.months!).toBeLessThan(c.months!); expect(m.months!).toBeGreaterThanOrEqual(o.months!); expect(m.months!).toBeLessThanOrEqual(c.months!);
    expect(c.targetMinor).toBeGreaterThan(o.targetMinor);
    expect(r.range.fromMonths).toBe(o.months); expect(r.range.toMonths).toBe(c.months);
    expect(r.grid).toHaveLength(3); expect(r.grid[0].cells).toHaveLength(3);
    expect(rangeLabel(r.range)).toMatch(/^About \d+ to \d+ years$/);
  });
  it("labels already-there, unreachable and mixed cases honestly", () => {
    expect(rangeLabel({ fromMonths: 0, toMonths: 0, unreachable: false })).toMatch(/already cover/);
    expect(rangeLabel({ fromMonths: null, toMonths: null, unreachable: true })).toMatch(/More than 80 years/);
    expect(rangeLabel({ fromMonths: 120, toMonths: null, unreachable: true })).toBe("From about 10 years in the optimistic case to more than 80 in the cautious one");
    expect(rangeLabel({ fromMonths: 120, toMonths: 125, unreachable: false })).toBe("About 10 years");
    const rich = scenarios({ ...A, currentMinor: 5_000_000_000 }); expect(rangeLabel(rich.range)).toMatch(/already/i);
  });
  it("never produces anything shaped like a date", () => {
    expect(JSON.stringify(scenarios(A))).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(rangeLabel(scenarios(A).range)).not.toMatch(/\b20\d\d\b/);
  });
});
describe("validate", () => {
  it("rejects nonsense", () => {
    expect(validate(A)).toBeNull();
    expect(validate({ ...A, annualSpendMinor: 0 })).toMatch(/yearly spending/);
    expect(validate({ ...A, returnLowBp: 700 })).toMatch(/lowest first/);
    expect(validate({ ...A, withdrawalLowBp: 50 })).toMatch(/1% and 10%/);
    expect(validate({ ...A, monthlySavingMinor: -1 })).toMatch(/cannot be negative/);
  });
});
