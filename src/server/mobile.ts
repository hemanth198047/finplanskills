import crypto from "node:crypto";
import { db, newId, nowIso } from "./db.ts";
import { audit } from "./audit.ts";
import { checkLogin, findUserByEmail, tooManyAttempts, recordFailedAttempt, clearAttempts, hashToken } from "./auth.ts";
import { contextForUser, type Ctx } from "./context.ts";
import { buildDashboard } from "./dashboard.ts";
import { listTransactions } from "./transactions.ts";
import { REPORTS, runReport } from "./report-catalog.ts";
import { periodFor, shiftPeriod, todayIn, isValidISODate, type PeriodKind } from "@/domain/dates";

export const DEVICE_DAYS = 90, MAX_DEVICES = 10;
export class MobileError extends Error { constructor(m: string, public status = 400) { super(m); } }

/** Sign in from the phone app. Same rules as the website: the attempt limit applies and a wrong email looks the same as a wrong password. */
export function mobileLogin(email: string, password: string, deviceName: string) {
  const e = String(email ?? "").trim(), pw = String(password ?? "");
  if (!e || !pw) throw new MobileError("Enter your email and password.");
  if (tooManyAttempts(e)) throw new MobileError("Too many tries. Please wait about 15 minutes, then try again.", 429);
  const uid = checkLogin(e, pw);
  if (!uid) { recordFailedAttempt(e); throw new MobileError("That email and password do not match.", 401); }
  clearAttempts(e);
  const user = findUserByEmail(e)!, ctx = contextForUser({ id: uid, display_name: user.display_name, email: user.email });
  if (!ctx) throw new MobileError("Finish setting up your household on the website first, then sign in here.", 409);
  const token = crypto.randomBytes(32).toString("base64url"), expires = new Date(Date.now() + DEVICE_DAYS * 86400_000).toISOString();
  const name = String(deviceName ?? "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 60) || "Phone";
  const d = db();
  d.prepare("INSERT INTO device_tokens(id,user_id,name,created_at,expires_at) VALUES (?,?,?,?,?)").run(hashToken(token), uid, name, nowIso(), expires);
  const old = d.prepare("SELECT id FROM device_tokens WHERE user_id=? ORDER BY created_at DESC LIMIT -1 OFFSET ?").all(uid, MAX_DEVICES) as { id: string }[];
  for (const o of old) d.prepare("DELETE FROM device_tokens WHERE id=?").run(o.id);
  audit({ userId: uid, householdId: ctx.household.id, action: "device.signed_in", detail: name });
  return { token, expires, user: { name: user.display_name, email: user.email }, household: { name: ctx.household.name, currency: ctx.household.currency, locale: ctx.household.locale } };
}

export function tokenFrom(req: Request): string | null {
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer ([A-Za-z0-9_-]{20,100})$/);
  return m ? m[1] : null;
}
/** The signed-in person for a request from the phone app, or null. Expired tokens are deleted. */
export function ctxForRequest(req: Request): Ctx | null {
  const t = tokenFrom(req); if (!t) return null;
  const id = hashToken(t), d = db();
  const r = d.prepare("SELECT t.expires_at, u.id, u.display_name, u.email FROM device_tokens t JOIN users u ON u.id=t.user_id WHERE t.id=?").get(id) as { expires_at: string; id: string; display_name: string; email: string } | undefined;
  if (!r) return null;
  if (r.expires_at < nowIso()) { d.prepare("DELETE FROM device_tokens WHERE id=?").run(id); return null; }
  d.prepare("UPDATE device_tokens SET last_used_at=? WHERE id=?").run(nowIso(), id);
  return contextForUser({ id: r.id, display_name: r.display_name, email: r.email });
}
export function mobileLogout(req: Request) { const t = tokenFrom(req); if (t) db().prepare("DELETE FROM device_tokens WHERE id=?").run(hashToken(t)); }

export function listDevices(userId: string) {
  return db().prepare("SELECT id,name,created_at createdAt,last_used_at lastUsedAt FROM device_tokens WHERE user_id=? ORDER BY created_at DESC").all(userId) as { id: string; name: string; createdAt: string; lastUsedAt: string | null }[];
}
export function revokeDevice(userId: string, id: string) {
  db().prepare("DELETE FROM device_tokens WHERE id=? AND user_id=?").run(id, userId);
  audit({ userId, action: "device.revoked" });
}

/** Home screen: the month so far, balances the person can see, and the latest entries. Built by the same code as the website's Home. */
export function mobileSummary(ctx: Ctx) {
  const today = todayIn(ctx.household.time_zone), period = periodFor("month", today), d = buildDashboard(ctx, period, shiftPeriod(period, -1));
  return {
    household: { name: ctx.household.name, currency: ctx.household.currency, locale: ctx.household.locale }, today, period: { start: period.start, end: period.end, label: period.label },
    flow: d.flow, prevFlow: d.prevFlow, liquidMinor: d.liquid_minor, owedOnCardsMinor: d.owed_on_cards_minor, debtsMinor: d.debts_minor, mixedCurrency: d.mixed_currency,
    accounts: d.accounts.filter((a) => !a.redacted).map((a) => ({ id: a.id, name: a.name, kind: a.kind, balanceMinor: a.balance_minor, currency: a.currency, stale: a.stale })),
    topCategories: d.categories.slice(0, 6), review: d.review, hasAccounts: d.has_accounts,
  };
}
const txOut = (t: ReturnType<typeof listTransactions>[number]) => ({ id: t.id, accountName: t.account_name, kind: t.kind, amountMinor: t.amount_minor, currency: t.currency, date: t.date, description: t.description, categoryName: t.category_name, categoryEmoji: t.category_emoji, source: t.source, verification: t.verification });
export function mobileActivity(ctx: Ctx, o: { before?: string | null; limit?: number }) {
  const limit = Math.min(Math.max(Math.floor(o.limit ?? 30), 1), 100);
  const end = o.before && isValidISODate(o.before) ? o.before : undefined;
  const rows = listTransactions(ctx, { end, limit, offset: 0 });
  return { items: rows.map(txOut) };
}
export const mobileReportList = () => REPORTS.map((r) => ({ id: r.id, title: r.title, blurb: r.blurb, group: r.group, usesPeriod: r.usesPeriod }));
export function mobileReport(ctx: Ctx, id: string, kind: string | null) {
  if (!REPORTS.some((r) => r.id === id)) throw new MobileError("That report does not exist.", 404);
  const k = (["week", "month", "quarter", "half", "year"].includes(kind ?? "") ? kind : "month") as Exclude<PeriodKind, "custom" | "day">;
  const today = todayIn(ctx.household.time_zone);
  return runReport(ctx, id, { period: periodFor(k, today), today });
}
