import { guessSettings, parseDate, type Grid } from "./importer";

/** A piece of text with where it sat on the page. y grows upwards, as in PDF. Pure: no file access. */
export interface TextItem { str: string; x: number; y: number; w: number; h: number }
interface Cell { text: string; x0: number; x1: number }
interface Line { y: number; cells: Cell[]; h: number }

const NUMERIC = /^[(\-+]?[\d,]+(\.\d+)?\)?(\s?(dr|cr)\.?)?$/i;

export function groupLines(items: TextItem[]): Line[] {
  const its = items.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: { y: number; h: number; items: TextItem[] }[] = [];
  for (const it of its) {
    const l = lines[lines.length - 1];
    if (l && Math.abs(l.y - it.y) <= Math.max(2, 0.45 * Math.max(it.h, l.h))) { l.items.push(it); l.h = Math.max(l.h, it.h); }
    else lines.push({ y: it.y, h: it.h, items: [it] });
  }
  return lines.map((l) => {
    const sorted = l.items.sort((a, b) => a.x - b.x), cells: Cell[] = [];
    for (const it of sorted) {
      const prev = cells[cells.length - 1], gap = prev ? it.x - prev.x1 : 0, limit = Math.max(5, 0.9 * (it.h || 9));
      // Two separate numbers side by side are two columns (a credit next to a balance), never one number.
      const bothNumbers = prev && NUMERIC.test(prev.text) && NUMERIC.test(it.str.trim());
      if (prev && gap <= limit && !bothNumbers) { prev.text += (gap > 0.12 * (it.h || 9) ? " " : "") + it.str.trim(); prev.x1 = Math.max(prev.x1, it.x + it.w); }
      else cells.push({ text: it.str.trim(), x0: it.x, x1: it.x + it.w });
    }
    return { y: l.y, h: l.h || 9, cells };
  });
}

const norm = (cells: Cell[]) => cells.map((c) => c.text.toLowerCase()).join("|");

/**
 * Turns the text of a statement into rows of cells, using the column headings to decide which column each piece
 * belongs to (a blank Withdrawals cell must not shift the Deposits amount into the wrong place). The result goes to the
 * same review screen as a CSV: the person still checks every row and the balance check, and nothing is saved silently.
 */
export function layoutToGrid(pages: TextItem[][]): { grid: Grid; headerFound: boolean } {
  const grid: Grid = []; let header: Cell[] | null = null, headerKey = "", cols: { x0: number; x1: number }[] = [];
  let descCol = -1, dateCol = 0, lastTxn: number | null = null, lastTxnY = 0, lastPage = -1, spacing: number[] = [];
  pages.forEach((items, pageNo) => {
    const lines = groupLines(items);
    for (const ln of lines) {
      const text = norm(ln.cells);
      if (!header) {
        const g = ln.cells.length >= 3 ? guessSettings([ln.cells.map((c) => c.text)]) : null;
        if (g) { header = ln.cells; headerKey = text; cols = ln.cells.map((c) => ({ x0: c.x0, x1: c.x1 })); descCol = g.descCol; dateCol = g.dateCol; grid.push(ln.cells.map((c) => c.text)); lastTxn = null; continue; }
        grid.push(ln.cells.map((c) => c.text)); continue;
      }
      if (text === headerKey) { lastTxn = null; continue; } // the heading repeated at the top of each page
      const row = new Array<string>(cols.length).fill("");
      for (const c of ln.cells) {
        let idx: number;
        if (NUMERIC.test(c.text)) {
          let best = 0, bd = Infinity;
          cols.forEach((h, i) => { const d = Math.min(Math.abs(c.x1 - h.x1), Math.abs(c.x0 - h.x0)); if (d < bd) { bd = d; best = i; } });
          idx = best;
        } else {
          idx = 0; cols.forEach((h, i) => { if (h.x0 <= c.x0 + 3) idx = i; });
        }
        row[idx] = row[idx] ? `${row[idx]} ${c.text}` : c.text;
      }
      const isTxn = parseDate(row[dateCol] ?? "", "dmy") !== null;
      const hasNumber = ln.cells.some((c) => NUMERIC.test(c.text));
      if (isTxn) { grid.push(row); lastTxn = grid.length - 1; if (lastPage === pageNo && lastTxnY) spacing.push(Math.abs(lastTxnY - ln.y)); lastTxnY = ln.y; lastPage = pageNo; continue; }
      // A wrapped line of the previous description: close below it, same page, text only, inside the description column.
      const med = spacing.length ? [...spacing].sort((a, b) => a - b)[Math.floor(spacing.length / 2)] : 14;
      const nextX = descCol >= 0 && descCol + 1 < cols.length ? cols[descCol + 1].x0 : Infinity;
      const inDesc = descCol >= 0 && ln.cells.every((c) => c.x0 >= cols[descCol].x0 - 3 && c.x1 <= nextX + 3);
      if (lastTxn !== null && lastPage === pageNo && !hasNumber && inDesc && lastTxnY - ln.y <= med * 1.6) { grid[lastTxn][descCol] = `${grid[lastTxn][descCol]} ${ln.cells.map((c) => c.text).join(" ")}`.trim(); lastTxnY = ln.y; continue; }
      grid.push(row); lastTxn = null;
    }
  });
  return { grid, headerFound: header !== null };
}
