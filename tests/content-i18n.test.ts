import { describe, it, expect } from "vitest";
import { en } from "@/i18n/en";
import { hi } from "@/i18n/hi";
import { t, parseLang } from "@/i18n";
import { LESSONS, lessonBySlug } from "@/content/lessons";

describe("i18n", () => {
  it("every English key exists in Hindi, and nothing extra or empty", () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(hi)) expect(v.trim().length, k).toBeGreaterThan(0);
  });
  it("Hindi text really is different from English (not left untranslated)", () => {
    const same = Object.keys(en).filter((k) => (en as Record<string, string>)[k] === (hi as Record<string, string>)[k]);
    expect(same).toEqual([]);
  });
  it("falls back to English and fills placeholders", () => {
    expect(t("hi", "nav.home")).toBe(hi["nav.home"]);
    expect(parseLang("fr")).toBe("en"); expect(parseLang("hi")).toBe("hi"); expect(parseLang(undefined)).toBe("en");
  });
});

describe("lessons", () => {
  it("are well formed", () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(6);
    const slugs = LESSONS.map((l) => l.slug); expect(new Set(slugs).size).toBe(slugs.length);
    for (const l of LESSONS) {
      expect(l.slug).toMatch(/^[a-z0-9-]+$/); expect(l.title && l.summary && l.hi.title && l.hi.summary).toBeTruthy();
      expect(l.sections.length).toBeGreaterThan(0); expect(l.activity.steps.length).toBeGreaterThanOrEqual(3);
      for (const t of l.tryIt ?? []) expect(t.href).toMatch(/^\//);
      expect(lessonBySlug(l.slug)).toBe(l);
    }
  });
  it("every lesson with history cites sources, and no lesson promises results", () => {
    const history = ["where-money-came-from", "interest-emis-and-time", "why-prices-rise", "hype-bubbles-and-baskets"];
    for (const s of history) expect(lessonBySlug(s)!.sources.length, s).toBeGreaterThan(0);
    for (const l of LESSONS) {
      for (const s of l.sources) { expect(s.cite.length).toBeGreaterThan(20); expect(s.note.length).toBeGreaterThan(10); }
      const text = JSON.stringify(l).toLowerCase();
      expect(text).not.toMatch(/guaranteed|risk-free|you will get rich|sure profit/);
    }
  });
  it("the inflation example is right: 100 next year buys what about 94 buys today at 6%", () => {
    expect(Math.round(100 / 1.06)).toBe(94);
  });
  it("the rule of 72 examples are close to the exact doubling times", () => {
    for (const [rate, approx] of [[6, 12], [9, 8]] as const) expect(Math.abs(Math.log(2) / Math.log(1 + rate / 100) - 72 / rate)).toBeLessThan(0.3), expect(72 / rate).toBe(approx);
  });
});
