import { describe, it, expect } from "vitest";
import { emiFor, simulate, priorityOrder, type DebtInput } from "@/domain/debt";

const d = (id: string, bal: number, rateBp: number, pay: number): DebtInput => ({ id, name: id, balanceMinor: bal, rateBp, paymentMinor: pay });

describe("emiFor", () => {
  it("matches the standard EMI for 10 lakh at 9% over 20 years", () => {
    expect(emiFor(100_000_000, 900, 240)).toBe(899_726); // 8,997.26 rupees a month
  });
  it("handles zero interest and bad input", () => {
    expect(emiFor(120_000, 0, 12)).toBe(10_000);
    expect(emiFor(100, 0, 3)).toBe(34);
    expect(emiFor(0, 900, 12)).toBeNull(); expect(emiFor(100, 900, 0)).toBeNull();
  });
  it("pays the loan off when used in the simulation", () => {
    const e = emiFor(50_000_000, 1000, 60)!;
    const r = simulate([d("a", 50_000_000, 1000, e)], 0, "minimum");
    expect(r.months).toBe(60);
  });
});

describe("simulate", () => {
  it("zero-interest loan clears in balance/payment months with no interest", () => {
    const r = simulate([d("a", 100_000, 0, 10_000)], 0, "minimum");
    expect(r).toMatchObject({ months: 10, interestMinor: 0, paidMinor: 100_000 });
  });
  it("charges rate/12 on the balance each month", () => {
    const r = simulate([d("a", 120_000, 1200, 60_000)], 0, "minimum"); // 1% a month
    // m1: 120000+1200-60000=61200; m2: +612 -> 61812, pay 60000 -> 1812; m3: +18 -> 1830 cleared
    expect(r.months).toBe(3); expect(r.interestMinor).toBe(1200 + 612 + 18);
  });
  it("a payment that cannot cover interest is flagged and never finishes", () => {
    const r = simulate([d("a", 1_000_000, 3600, 20_000)], 0, "minimum"); // interest 30,000 a month
    expect(r.months).toBeNull(); expect(r.stuck).toEqual(["a"]);
  });
  it("extra money shortens the time and lowers interest", () => {
    const debts = [d("a", 500_000, 1800, 20_000), d("b", 300_000, 1200, 15_000)];
    const base = simulate(debts, 0, "minimum"), av = simulate(debts, 10_000, "avalanche");
    expect(av.months!).toBeLessThan(base.months!); expect(av.interestMinor).toBeLessThan(base.interestMinor);
  });
  it("avalanche never costs more interest than snowball here, and orders differ as expected", () => {
    const debts = [d("big-high", 900_000, 2400, 30_000), d("small-low", 100_000, 800, 8_000)];
    expect(priorityOrder(debts, "avalanche")).toEqual(["big-high", "small-low"]);
    expect(priorityOrder(debts, "snowball")).toEqual(["small-low", "big-high"]);
    const av = simulate(debts, 20_000, "avalanche"), sn = simulate(debts, 20_000, "snowball");
    expect(av.interestMinor).toBeLessThanOrEqual(sn.interestMinor);
    expect(sn.debts.find((x) => x.id === "small-low")!.paidOffMonth!).toBeLessThan(av.debts.find((x) => x.id === "small-low")!.paidOffMonth!);
  });
  it("rolls freed-up payments onto the next debt", () => {
    const debts = [d("a", 20_000, 0, 10_000), d("b", 100_000, 0, 10_000)];
    expect(simulate(debts, 0, "minimum").months).toBe(10);
    expect(simulate(debts, 0, "avalanche").months).toBe(6); // 2 months for a, then 20,000 a month on b
  });
  it("conserves money: total paid equals starting balances plus interest", () => {
    for (const s of ["minimum", "avalanche", "snowball"] as const) {
      const debts = [d("a", 734_511, 1475, 21_000), d("b", 128_007, 3600, 6_500), d("c", 55_000, 0, 5_000)];
      const r = simulate(debts, 7_000, s);
      expect(r.months).not.toBeNull();
      expect(r.paidMinor).toBe(debts.reduce((a, x) => a + x.balanceMinor, 0) + r.interestMinor);
    }
  });
  it("ignores debts already at zero and handles an empty list", () => {
    expect(simulate([], 100, "avalanche")).toMatchObject({ months: 0, interestMinor: 0 });
    expect(simulate([d("a", 0, 1000, 100)], 0, "minimum").months).toBe(0);
  });
});
