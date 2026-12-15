import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { pdfToGrid, PdfReadError } from "@/server/pdf-grid";
import { layoutToGrid, type TextItem } from "@/domain/pdf-layout";
import { applySettings, guessSettings } from "@/domain/importer";

const load = (n: string) => new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`));
const expected = (L: string) => JSON.parse(fs.readFileSync(`tests/fixtures/fictional-statement-${L}.expected.json`, "utf8")) as [number, string, number | null, number | null, number][];

// These are fictional statements generated for the tests. Real bank PDFs have not been tested.
describe.each(["A", "B"])("fictional statement layout %s", (L) => {
  it("reads every row with money in the right column and a passing balance check", async () => {
    const { grid, headerFound, pages } = await pdfToGrid(load(`fictional-statement-${L}.pdf`));
    expect(headerFound).toBe(true); expect(pages).toBe(1);
    const s = guessSettings(grid)!; expect(s).not.toBeNull();
    const r = applySettings(grid, s, "INR");
    const exp = expected(L);
    expect(r.rows.length).toBe(exp.length);
    expect(r.rows.every((x) => x.problems.length === 0)).toBe(true);
    r.rows.forEach((row, i) => {
      const [, , w, cr] = exp[i];
      expect(row.amountMinor).toBe(w ? -Math.round(w * 100) : Math.round(cr! * 100));
      expect(row.balanceMinor).toBe(Math.round(exp[i][4] * 100));
    });
    expect(r.balanceCheck).toMatchObject({ mismatches: 0 });
    expect(r.balanceCheck!.checked).toBeGreaterThan(30);
  });
  it("joins a wrapped narration line and ignores page footers", async () => {
    const { grid } = await pdfToGrid(load(`fictional-statement-${L}.pdf`));
    expect(grid.filter((r) => r.join(" ").includes("CONTINUED LINE OF NARRATION"))).toHaveLength(1);
    expect(grid.some((r) => r.join(" ").includes("Page footer") && r.join(" ").includes("CONTINUED"))).toBe(false);
  });
});

describe("layoutToGrid (pure)", () => {
  const it_ = (str: string, x: number, y: number, w = str.length * 5): TextItem => ({ str, x, y, w, h: 9 });
  it("keeps a blank column blank so deposits never slide into withdrawals", () => {
    const page = [it_("Date", 10, 100), it_("Narration", 70, 100), it_("Debit", 200, 100), it_("Credit", 260, 100), it_("Balance", 320, 100),
      it_("01/02/2026", 10, 86), it_("SALARY", 70, 86), it_("5,000.00", 262, 86), it_("15,000.00", 322, 86)];
    const { grid } = layoutToGrid([page]);
    expect(grid[1]).toEqual(["01/02/2026", "SALARY", "", "5,000.00", "15,000.00"]);
  });
  it("without a recognisable heading it returns raw lines and says so", () => {
    const { headerFound, grid } = layoutToGrid([[it_("hello", 10, 100), it_("world", 10, 80)]]);
    expect(headerFound).toBe(false); expect(grid).toEqual([["hello"], ["world"]]);
  });
  it("repeats of the heading on later pages are dropped", () => {
    const head = (y: number) => [it_("Date", 10, y), it_("Narration", 70, y), it_("Debit", 200, y), it_("Credit", 260, y), it_("Balance", 320, y)];
    const { grid } = layoutToGrid([[...head(100), it_("01/02/2026", 10, 86), it_("A", 70, 86), it_("1.00", 202, 86), it_("9.00", 322, 86)], [...head(100), it_("02/02/2026", 10, 86), it_("B", 70, 86), it_("1.00", 202, 86), it_("8.00", 322, 86)]]);
    expect(grid.filter((r) => r.includes("Narration"))).toHaveLength(1); expect(grid).toHaveLength(3);
  });
});

describe("refuses what it cannot read safely", () => {
  it("garbage, a password-locked PDF (never asking for the password) and a scan with no text", async () => {
    await expect(pdfToGrid(new Uint8Array([1, 2, 3]))).rejects.toThrow(PdfReadError);
    await expect(pdfToGrid(load("fictional-locked.pdf"))).rejects.toThrow(/locked with a password.*never asks/);
    await expect(pdfToGrid(load("fictional-scan.pdf"))).rejects.toThrow(/scan or a photo/);
  });
});
