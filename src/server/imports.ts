import { categoryFor } from "./rules.ts";
import crypto from "node:crypto";
import { db, newId, nowIso, tx } from "./db.ts";
import { audit } from "./audit.ts";
import { getAccount, setCurrentBalance, NotFoundError } from "./accounts.ts";
import { currencyExponent } from "@/domain/money";
import { addDays } from "@/domain/dates";
import {
  applySettings, blankSettings, fingerprintKeys, guessSettings, parseDelimited,
  type Grid, type ImportSettings, type ParseResult,
} from "@/domain/importer";
import { pdfToGrid, PdfReadError } from "./pdf-grid.ts";
import type { Ctx } from "./context.ts";

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 2000;
const STAGE_HOURS = 24;

export class ImportError extends Error {}

/** Turns an uploaded file into a grid of text cells, in memory. The file itself is never written anywhere. */
export async function readGrid(filename: string, bytes: Uint8Array, currency: string): Promise<Grid> {
  let grid: Grid;
  if (bytes.byteLength === 0) throw new ImportError("That file is empty.");
  if (bytes.byteLength > MAX_BYTES) throw new ImportError("That file is larger than 5 MB. Download a shorter date range and try again.");
  const lower = filename.toLowerCase();
  const head = Buffer.from(bytes.slice(0, 8));
  const isZip = head[0] === 0x50 && head[1] === 0x4b;               // .xlsx is a zip container
  const isOle = head[0] === 0xd0 && head[1] === 0xcf;               // legacy .xls
  const isPdf = head.subarray(0, 4).toString() === "%PDF";
  if (isPdf || lower.endsWith(".pdf")) {
    if (!isPdf) throw new ImportError("That file is named .pdf but is not a PDF.");
    try { grid = (await pdfToGrid(bytes)).grid; } catch (e) { throw e instanceof PdfReadError ? new ImportError(e.message) : e; }
    grid = grid.filter((r) => r.some((c) => c !== ""));
    if (grid.length < 2) throw new ImportError("We could not find any rows in that PDF.");
    return grid;
  }
  if (isOle || lower.endsWith(".xls") && !isZip) {
    const text = Buffer.from(bytes).toString("utf8", 0, 2000);
    if (!isOle && /<table|<html/i.test(text)) throw new ImportError("This .xls file is really a web page saved with an Excel name. Open it in Excel or Numbers and save it as .xlsx or CSV, then upload that.");
    if (!isOle) { /* some banks name a CSV/TXT export .xls: fall through to text parsing */ }
    else throw new ImportError("Older .xls files are not supported yet. Open it in Excel, Numbers or Google Sheets, choose Save as .xlsx (or CSV), and upload that.");
  }
  if (isZip) {
    const { default: readXlsx } = await import("read-excel-file/node");
    let sheets: { sheet: string; data: unknown[][] }[];
    try { sheets = (await readXlsx(Buffer.from(bytes))) as unknown as typeof sheets; } catch { throw new ImportError("We could not open that Excel file. It may be damaged or protected with a password. Remove the password in Excel and try again."); }
    const sheet = sheets.find((s) => s.data.length > 1) ?? sheets[0];
    if (!sheet) throw new ImportError("That workbook has no sheets with data.");
    const exp = currencyExponent(currency);
    grid = sheet.data.map((row) => row.map((v) => {
      if (v === null || v === undefined) return "";
      if (typeof v === "number") return String(Math.round(v * 10 ** exp) / 10 ** exp);
      if (v instanceof Date) return v.toISOString();
      return String(v).trim();
    }));
  } else {
    let text = Buffer.from(bytes).toString("utf8");
    if (text.includes("�")) text = Buffer.from(bytes).toString("latin1");
    if (/^PK|\u0000/.test(text.slice(0, 20))) throw new ImportError("That does not look like a statement file. Upload a CSV, TXT or Excel (.xlsx) file.");
    grid = parseDelimited(text);
  }
  grid = grid.filter((r) => r.some((c) => c !== ""));
  if (grid.length < 2) throw new ImportError("We could not find any rows in that file.");
  return grid;
}

function accountSettings(accountId: string): ImportSettings | null {
  const r = db().prepare("SELECT settings_json FROM account_import_profiles WHERE account_id=?").get(accountId) as { settings_json: string } | undefined;
  return r ? (JSON.parse(r.settings_json) as ImportSettings) : null;
}

function purgeExpired() {
  const d = db();
  d.prepare("UPDATE import_batches SET raw_json='[]', status='cancelled' WHERE status='staged' AND expires_at < ?").run(nowIso());
}

export async function stageImport(ctx: Ctx, accountId: string, filename: string, bytes: Uint8Array) {
  const a = getAccount(ctx, accountId, "edit");
  purgeExpired();
  const grid = await readGrid(filename, bytes, a.currency);
  const limited = grid.slice(0, MAX_ROWS + 80);
  const settings = accountSettings(a.id) ?? guessSettings(limited) ?? blankSettings();
  // A remembered mapping is only trusted if its header row still looks like one in this file.
  const id = newId();
  db().prepare(
    "INSERT INTO import_batches(id,household_id,account_id,created_by,filename,raw_json,settings_json,row_count,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
  ).run(id, ctx.household.id, a.id, ctx.memberId, filename.slice(0, 120), JSON.stringify(limited), JSON.stringify(settings), limited.length, nowIso(), new Date(Date.now() + STAGE_HOURS * 3600_000).toISOString());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "import.staged", targetType: "account", targetId: a.id });
  return id;
}

interface BatchRow { id: string; account_id: string; filename: string; raw_json: string; settings_json: string; status: string; row_count: number; imported_count: number; created_by: string; committed_at: string | null }
export function getBatchRow(ctx: Ctx, id: string): BatchRow {
  const b = db().prepare("SELECT * FROM import_batches WHERE id=? AND household_id=?").get(id, ctx.household.id) as BatchRow | undefined;
  if (!b) throw new NotFoundError("That import");
  getAccount(ctx, b.account_id, "edit");
  return b;
}

export interface ReviewRow {
  index: number; date: string | null; description: string; amountMinor: number | null; problems: string[];
  state: "new" | "already_imported" | "maybe_manual" | "problem"; hash: string | null;
}
export interface Review {
  id: string; accountId: string; accountName: string; currency: string; filename: string; status: string;
  settings: ImportSettings; grid: Grid; parse: ParseResult; rows: ReviewRow[]; tooMany: boolean;
  accountBalanceMinor: number; counts: { new: number; already: number; maybe: number; problems: number };
  importedCount: number; fromPdf: boolean;
}

export function getReview(ctx: Ctx, id: string): Review {
  const b = getBatchRow(ctx, id);
  const a = getAccount(ctx, b.account_id, "edit");
  const grid = JSON.parse(b.raw_json) as Grid;
  const settings = JSON.parse(b.settings_json) as ImportSettings;
  const parse = applySettings(grid, settings, a.currency);
  const keys = fingerprintKeys(a.id, parse.rows);
  const known = new Set(
    (db().prepare("SELECT import_hash h FROM transactions WHERE account_id=? AND import_hash IS NOT NULL").all(a.id) as { h: string }[]).map((r) => r.h),
  );
  const hashes = keys.map((k) => (k ? crypto.createHash("sha256").update(k).digest("hex") : null));
  const manual = db().prepare("SELECT date, amount_minor FROM transactions WHERE account_id=? AND import_hash IS NULL AND source='user_entered'").all(a.id) as { date: string; amount_minor: number }[];
  const manualSet = new Set(manual.map((m) => `${m.date}|${m.amount_minor}`));
  const rows: ReviewRow[] = parse.rows.slice(0, MAX_ROWS).map((r, i) => {
    let state: ReviewRow["state"] = "new";
    if (r.problems.length) state = "problem";
    else if (hashes[i] && known.has(hashes[i]!)) state = "already_imported";
    else if (r.date && r.amountMinor !== null && [-1, 0, 1].some((d) => manualSet.has(`${addDays(r.date!, d)}|${r.amountMinor}`))) state = "maybe_manual";
    return { index: r.index, date: r.date, description: r.description, amountMinor: r.amountMinor, problems: r.problems, state, hash: hashes[i] };
  });
  const c = (s: ReviewRow["state"]) => rows.filter((r) => r.state === s).length;
  return {
    id: b.id, accountId: a.id, accountName: a.name, currency: a.currency, filename: b.filename, status: b.status, settings, grid, parse, rows,
    tooMany: parse.rows.length > MAX_ROWS, accountBalanceMinor: a.balance_minor,
    counts: { new: c("new"), already: c("already_imported"), maybe: c("maybe_manual"), problems: c("problem") }, importedCount: b.imported_count, fromPdf: /\.pdf$/i.test(b.filename),
  };
}

export function saveSettings(ctx: Ctx, id: string, s: ImportSettings) {
  const b = getBatchRow(ctx, id);
  if (b.status !== "staged") throw new ImportError("This import is already finished.");
  const clean: ImportSettings = {
    headerRow: Math.max(-1, Math.floor(s.headerRow)), dateCol: s.dateCol, descCol: s.descCol, debitCol: s.debitCol, creditCol: s.creditCol,
    amountCol: s.amountCol, typeCol: s.typeCol, balanceCol: s.balanceCol,
    dateFormat: s.dateFormat === "mdy" || s.dateFormat === "ymd" ? s.dateFormat : "dmy", positiveMeans: s.positiveMeans === "out" ? "out" : "in",
  };
  const j = JSON.stringify(clean);
  db().prepare("UPDATE import_batches SET settings_json=? WHERE id=?").run(j, id);
  db().prepare("INSERT INTO account_import_profiles(account_id,settings_json,updated_at) VALUES (?,?,?) ON CONFLICT(account_id) DO UPDATE SET settings_json=excluded.settings_json, updated_at=excluded.updated_at")
    .run(b.account_id, j, nowIso());
}

export interface CommitInput { include: Set<number>; categories: Map<number, string>; updateBalance: boolean; /** For a PDF: the person says they compared the rows with their statement. */ checkedAgainstStatement?: boolean }
export function commitImport(ctx: Ctx, id: string, input: CommitInput) {
  const review = getReview(ctx, id);
  if (review.status !== "staged") throw new ImportError("This import was already saved or cancelled.");
  if (review.fromPdf && !input.checkedAgainstStatement) throw new ImportError("Tick the box to confirm you compared these rows with your statement. Text read from a PDF can be wrong, so nothing is saved until you do.");
  const d = db();
  const validCats = new Set((d.prepare("SELECT id FROM categories WHERE household_id=?").all(ctx.household.id) as { id: string }[]).map((c) => c.id));
  const acct = getAccount(ctx, review.accountId, "edit");
  const scope = acct.visibility === "shared_details" ? "shared" : "personal";
  let added = 0, skipped = 0;
  const now = nowIso();
  tx(d, () => {
    const ins = d.prepare(
      `INSERT OR IGNORE INTO transactions(id,household_id,account_id,payer_member_id,kind,amount_minor,currency,date,description,description_original,category_id,scope,source,verification,import_hash,import_batch_id,created_by,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'imported','confirmed',?,?,?,?,?)`,
    );
    const raw = new Map(review.parse.rows.map((r) => [r.index, r]));
    for (const row of review.rows) {
      if (!input.include.has(row.index) || row.state === "problem" || row.state === "already_imported" || !row.hash) { if (input.include.has(row.index)) skipped++; continue; }
      const p = raw.get(row.index)!;
      const cat = input.categories.get(row.index);
      const original = (review.grid[row.index]?.[review.settings.descCol] ?? p.description).slice(0, 500);
      const res = ins.run(newId(), ctx.household.id, review.accountId, ctx.memberId, p.amountMinor! > 0 ? "income" : "expense", p.amountMinor!, review.currency, p.date!,
        p.description.slice(0, 200) || "Imported entry", original, (cat && validCats.has(cat) ? cat : null) ?? categoryFor(ctx.household.id, p.description, p.amountMinor!), scope, row.hash, id, ctx.memberId, now, now) as { changes: number };
      if (res.changes) added++; else skipped++;
    }
    d.prepare("UPDATE import_batches SET status='committed', raw_json='[]', imported_count=?, committed_at=? WHERE id=?").run(added, now, id);
  });
  if (input.updateBalance && review.parse.closingBalanceMinor !== null) {
    const closing = acct.kind === "card" || acct.kind === "loan" ? -Math.abs(review.parse.closingBalanceMinor) : review.parse.closingBalanceMinor;
    setCurrentBalance(ctx, review.accountId, closing);
  }
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "import.committed", targetType: "account", targetId: review.accountId, detail: `${added} added, ${skipped} skipped` });
  return { added, skipped };
}

export function cancelImport(ctx: Ctx, id: string) {
  const b = getBatchRow(ctx, id);
  if (b.status === "staged") db().prepare("UPDATE import_batches SET status='cancelled', raw_json='[]' WHERE id=?").run(id);
}

export function undoImport(ctx: Ctx, id: string) {
  const b = getBatchRow(ctx, id);
  if (b.status !== "committed") throw new ImportError("Only a saved import can be undone.");
  const r = db().prepare("DELETE FROM transactions WHERE import_batch_id=? AND household_id=?").run(id, ctx.household.id) as { changes: number };
  db().prepare("UPDATE import_batches SET status='undone' WHERE id=?").run(id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "import.undone", targetType: "account", targetId: b.account_id, detail: `${r.changes} removed` });
  return r.changes;
}

export function recentImports(ctx: Ctx, accountId: string) {
  getAccount(ctx, accountId, "edit");
  return db().prepare("SELECT id, filename, status, imported_count, committed_at FROM import_batches WHERE account_id=? AND status IN ('committed','undone') ORDER BY committed_at DESC LIMIT 5")
    .all(accountId) as { id: string; filename: string; status: string; imported_count: number; committed_at: string }[];
}
