import { parseMoney } from "./money";
import { isValidISODate, toISO } from "./dates";

/** Pure statement parsing. No file access and no I/O. Nothing here is trusted until a person reviews it. */
export type Grid = string[][];
export type DateFormat = "dmy" | "mdy" | "ymd";

export interface ImportSettings {
  headerRow: number;            // 0-based index of the row holding column names; -1 = none
  dateCol: number; descCol: number;
  debitCol: number; creditCol: number;   // -1 when not used
  amountCol: number; typeCol: number;    // single signed amount column (+ optional Dr/Cr column)
  balanceCol: number;
  dateFormat: DateFormat;
  /** For a single amount column with no sign or Dr/Cr marker: does a plain positive number mean money in or out? */
  positiveMeans: "in" | "out";
}

export interface ParsedRow {
  index: number;                // row index in the grid
  date: string | null;
  description: string;
  amountMinor: number | null;   // signed: in positive, out negative
  balanceMinor: number | null;
  problems: string[];
}
export interface ParseResult {
  rows: ParsedRow[];
  closingBalanceMinor: number | null;
  closingBalanceDate: string | null;
  balanceCheck: { checked: number; mismatches: number } | null;
  skipped: number;              // blank, total or footer rows ignored
}

/* ---------- delimited text ---------- */

export function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 30);
  let best = ",", bestScore = -1;
  for (const d of [",", "\t", ";", "|"]) {
    const counts = lines.map((l) => l.split(d).length - 1);
    const nonzero = counts.filter((c) => c > 0);
    if (!nonzero.length) continue;
    const score = nonzero.length * 100 + Math.max(...nonzero);
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

/** Minimal RFC-4180 style parser: quoted fields, escaped quotes, commas and newlines inside quotes. */
export function parseDelimited(text: string, delimiter = detectDelimiter(text)): Grid {
  const rows: Grid = [];
  let row: string[] = [], cell = "", inQ = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inQ) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
      else cell += c;
    } else if (c === '"' && cell === "") inQ = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

/* ---------- dates and amounts ---------- */

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const fullYear = (y: number) => (y >= 100 ? y : y < 70 ? 2000 + y : 1900 + y);

/** Returns YYYY-MM-DD or null. Any time of day is ignored. Ambiguous numeric dates follow `format` (day-first by default). */
export function parseDate(input: string, format: DateFormat = "dmy"): string | null {
  const s = input.trim().replace(/[T\s]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s?(Z|[AP]M)?$/i, "").trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return check(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\s\-/.]([A-Za-z]{3,9})[\s\-/.,]*(\d{2,4})$/);
  if (m) { const mo = MONTHS[m[2].toLowerCase().slice(0, 4)] ?? MONTHS[m[2].toLowerCase().slice(0, 3)]; return mo ? check(fullYear(+m[3]), mo, +m[1]) : null; }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const a = +m[1], b = +m[2], y = fullYear(+m[3]);
    return format === "mdy" ? check(y, a, b) : check(y, b, a);
  }
  return null;
}
function check(y: number, mo: number, d: number) { const iso = toISO(y, mo, d); return isValidISODate(iso) ? iso : null; }

/** Reads one amount cell. Understands signs, brackets, trailing Dr/Cr, and currency symbols. */
export function parseAmountCell(raw: string, currency: string): { minor: number | null; marker: "dr" | "cr" | null } {
  const s = raw.trim();
  if (!s || /^[-–—]+$/.test(s)) return { minor: null, marker: null };
  const marker = /\b(dr|debit)\.?\s*$/i.test(s) || /^(dr|debit)\b/i.test(s) ? "dr" : /\b(cr|credit)\.?\s*$/i.test(s) || /^(cr|credit)\b/i.test(s) ? "cr" : null;
  const cleaned = s.replace(/\b(dr|cr|debit|credit)\b\.?/gi, "").replace(/(INR|Rs\.?|₹|\$|€|£)/gi, "");
  const minor = parseMoney(cleaned, currency);
  return { minor, marker };
}

/* ---------- column detection ---------- */

const KW = {
  date: /\b(date|txn date|tran date|transaction date|posting date|post date|value date)\b/i,
  desc: /(narration|description|particulars|details|remarks|transaction remarks|merchant)/i,
  debit: /(debit|withdrawal|withdrawals|\bdr\b|paid out|money out)/i,
  credit: /(credit|deposit|deposits|\bcr\b|paid in|money in)/i,
  amount: /(^|\s)amount(\s|$|\()/i,
  type: /(dr\s*\/\s*cr|cr\s*\/\s*dr|^\s*type\s*$|transaction type|txn type)/i,
  balance: /(balance)/i,
};
const rank = (cell: string) => Object.entries(KW).filter(([, re]) => re.test(cell)).map(([k]) => k);

export function guessSettings(grid: Grid): ImportSettings | null {
  for (let r = 0; r < Math.min(grid.length, 60); r++) {
    const cats = new Set<string>();
    for (const c of grid[r]) for (const k of rank(c)) cats.add(k);
    const hasMoney = cats.has("debit") || cats.has("credit") || cats.has("amount");
    if (cats.has("date") && hasMoney && grid[r].filter((c) => c.trim()).length >= 3) {
      const h = grid[r];
      const find = (re: RegExp, skip: number[] = []) => h.findIndex((c, i) => !skip.includes(i) && re.test(c));
      const preferTxn = h.findIndex((c) => /(txn|tran|transaction|posting|post)/i.test(c) && KW.date.test(c));
      const dateCol = preferTxn >= 0 ? preferTxn : find(KW.date);
      const balanceCol = find(KW.balance);
      const typeCol = find(KW.type, [dateCol, balanceCol]);
      const debitCol = find(KW.debit, [dateCol, balanceCol, typeCol]);
      const creditCol = find(KW.credit, [dateCol, balanceCol, debitCol, typeCol]);
      const amountCol = find(KW.amount, [dateCol, balanceCol, debitCol, creditCol, typeCol]);
      const descCol = find(KW.desc, [dateCol, balanceCol, debitCol, creditCol, amountCol, typeCol]);
      return { headerRow: r, dateCol, descCol, debitCol, creditCol, amountCol, typeCol, balanceCol, dateFormat: "dmy", positiveMeans: "in" };
    }
  }
  return null;
}
export const blankSettings = (): ImportSettings => ({ headerRow: -1, dateCol: -1, descCol: -1, debitCol: -1, creditCol: -1, amountCol: -1, typeCol: -1, balanceCol: -1, dateFormat: "dmy", positiveMeans: "in" });

/* ---------- applying settings ---------- */

const cell = (row: string[], i: number) => (i >= 0 && i < row.length ? row[i] : "");
const TOTAL_ROW = /^(total|closing balance|opening balance|grand total|carried forward|brought forward|b\/f|c\/f|statement summary)/i;

export function applySettings(grid: Grid, s: ImportSettings, currency: string): ParseResult {
  const rows: ParsedRow[] = [];
  let skipped = 0;
  const start = s.headerRow + 1;
  for (let i = Math.max(start, 0); i < grid.length; i++) {
    const r = grid[i];
    const dateRaw = cell(r, s.dateCol);
    const desc = cell(r, s.descCol).replace(/\s+/g, " ").trim();
    const date = parseDate(dateRaw, s.dateFormat);
    if (!date) {
      // A row with no readable date is a footer, a page break, or a wrapped line; list it only if it has money in it.
      const hasMoney = [s.debitCol, s.creditCol, s.amountCol].some((c) => c >= 0 && parseAmountCell(cell(r, c), currency).minor !== null);
      if (!hasMoney || TOTAL_ROW.test(desc) || TOTAL_ROW.test(dateRaw)) { skipped++; continue; }
      rows.push({ index: i, date: null, description: desc, amountMinor: null, balanceMinor: null, problems: ["The date could not be read."] });
      continue;
    }
    if (TOTAL_ROW.test(desc)) { skipped++; continue; }
    const problems: string[] = [];
    let amount: number | null = null;
    if (s.debitCol >= 0 || s.creditCol >= 0) {
      const d = s.debitCol >= 0 ? parseAmountCell(cell(r, s.debitCol), currency).minor : null;
      const c = s.creditCol >= 0 ? parseAmountCell(cell(r, s.creditCol), currency).minor : null;
      if (d && c) problems.push("Both a debit and a credit were found on this row.");
      else if (d) amount = -Math.abs(d);
      else if (c) amount = Math.abs(c);
      else if (d === 0 || c === 0) amount = 0;
    } else if (s.amountCol >= 0) {
      const a = parseAmountCell(cell(r, s.amountCol), currency);
      const t = cell(r, s.typeCol).toLowerCase();
      if (a.minor !== null) {
        const raw = cell(r, s.amountCol).trim();
        const explicitNeg = a.minor < 0 || raw.startsWith("-") || raw.startsWith("(");
        if (a.marker === "dr" || /^(dr|debit|d|w|withdrawal)/.test(t)) amount = -Math.abs(a.minor);
        else if (a.marker === "cr" || /^(cr|credit|c|deposit)/.test(t)) amount = Math.abs(a.minor);
        else if (explicitNeg) amount = -Math.abs(a.minor);
        else amount = s.positiveMeans === "in" ? Math.abs(a.minor) : -Math.abs(a.minor);
      }
    } else problems.push("No amount column is chosen.");
    if (amount === null && !problems.length) problems.push("No amount was found on this row.");
    if (amount === 0) problems.push("The amount is zero.");
    const bal = s.balanceCol >= 0 ? parseAmountCell(cell(r, s.balanceCol), currency) : { minor: null, marker: null as null };
    const balanceMinor = bal.minor === null ? null : bal.marker === "dr" ? -Math.abs(bal.minor) : bal.minor;
    rows.push({ index: i, date, description: desc, amountMinor: amount, balanceMinor, problems });
  }
  return { rows, ...closing(rows), skipped };
}

/** Running-balance check: each row's balance should equal the neighbouring row's balance plus its own amount. A mismatch usually means a wrong column or sign. */
function closing(rows: ParsedRow[]) {
  const ok = rows.filter((r) => r.date && r.amountMinor !== null && r.balanceMinor !== null && r.problems.length === 0);
  if (ok.length === 0) return { closingBalanceMinor: null, closingBalanceDate: null, balanceCheck: null };
  const first = ok[0], last = ok[ok.length - 1];
  const descending = first.date! > last.date!;
  const chrono = descending ? [...ok].reverse() : ok;
  let checked = 0, mismatches = 0;
  for (let i = 1; i < chrono.length; i++) {
    checked++;
    if (chrono[i - 1].balanceMinor! + chrono[i].amountMinor! !== chrono[i].balanceMinor!) mismatches++;
  }
  const end = chrono[chrono.length - 1];
  return { closingBalanceMinor: end.balanceMinor, closingBalanceDate: end.date, balanceCheck: checked ? { checked, mismatches } : null };
}

/* ---------- idempotency ---------- */

export const normalizeDesc = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Stable identity for a row: account + date + amount + description + how many identical rows came before it in this file.
 * Re-uploading the same file (or an overlapping one) produces the same keys, so nothing is imported twice,
 * while two genuinely identical purchases on one day are still both kept.
 */
export function fingerprintKeys(accountId: string, rows: { date: string | null; amountMinor: number | null; description: string }[]): (string | null)[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    if (!r.date || r.amountMinor === null) return null;
    const base = `${accountId}|${r.date}|${r.amountMinor}|${normalizeDesc(r.description)}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}|${n}`;
  });
}
