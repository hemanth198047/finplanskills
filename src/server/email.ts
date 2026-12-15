import crypto from "node:crypto";
import { db, nowIso } from "./db.ts";
import { audit } from "./audit.ts";
import { alertsFor } from "./alerts.ts";
import { contextForUser, type Ctx } from "./context.ts";
import { todayIn, addDays } from "@/domain/dates";
import type { Mailer } from "./mailer.ts";

export class EmailError extends Error {}
export type Detail = "summary" | "details";
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const appUrl = () => (process.env.APP_URL ?? "").replace(/\/+$/, "");
const MAX_CONFIRMS_PER_DAY = 3, REPEAT_AFTER_DAYS = 7;

export interface EmailPrefs { status: "off" | "pending" | "active"; detail: Detail; address: string | null }
export function getEmailPrefs(ctx: Ctx): EmailPrefs {
  const r = db().prepare("SELECT status, detail, address FROM email_prefs WHERE member_id=?").get(ctx.memberId) as { status: "pending" | "active"; detail: Detail; address: string } | undefined;
  return r ? { status: r.status, detail: r.detail, address: r.address } : { status: "off", detail: "summary", address: null };
}

/** Sends a confirmation link to the account address. Nothing else is sent until the link is used. */
export async function requestEmail(ctx: Ctx, detail: Detail, mailer: Mailer | null) {
  if (!mailer) throw new EmailError("Email is not set up on this server.");
  if (detail !== "summary" && detail !== "details") throw new EmailError("Choose how much the emails should say.");
  const d = db(), now = nowIso(), today = now.slice(0, 10);
  const cur = d.prepare("SELECT confirm_sent_count c, confirm_window_start w FROM email_prefs WHERE member_id=?").get(ctx.memberId) as { c: number; w: string | null } | undefined;
  const sameDay = cur?.w === today, count = sameDay ? cur!.c : 0;
  if (count >= MAX_CONFIRMS_PER_DAY) throw new EmailError("A confirmation email was already sent a few times today. Check your inbox and spam folder, or try again tomorrow.");
  const token = crypto.randomBytes(32).toString("base64url");
  d.prepare(
    `INSERT INTO email_prefs(member_id,status,detail,address,token_hash,confirm_sent_count,confirm_window_start,created_at) VALUES (?,?,?,?,?,?,?,?)
     ON CONFLICT(member_id) DO UPDATE SET status='pending', detail=excluded.detail, address=excluded.address, token_hash=excluded.token_hash, last_sent_on=NULL, last_keys_hash=NULL, confirm_sent_count=excluded.confirm_sent_count, confirm_window_start=excluded.confirm_window_start`,
  ).run(ctx.memberId, "pending", detail, ctx.email, sha(token), count + 1, today, now);
  await mailer.send({
    to: ctx.email, subject: "Confirm Hearth reminder emails",
    text: `Hello ${ctx.userName},\n\nSomeone (hopefully you) asked for Hearth reminder emails to be sent to this address. To turn them on, open this link and press Confirm:\n\n${appUrl()}/email/confirm?t=${token}\n\nIf you did not ask for this, ignore this email and nothing will be sent.\n\nHearth is a planning and tracking tool, not financial advice.\n`,
  });
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "email.requested" });
}

function row(token: string) { return db().prepare("SELECT member_id, status FROM email_prefs WHERE token_hash=?").get(sha(token)) as { member_id: string; status: string } | undefined; }
export const tokenKnown = (token: string) => (token.length >= 20 && !!row(token) ? row(token)!.status : null);

export function confirmEmail(token: string) {
  const r = token.length >= 20 ? row(token) : undefined;
  if (!r) throw new EmailError("This link is not valid any more.");
  db().prepare("UPDATE email_prefs SET status='active' WHERE member_id=?").run(r.member_id);
  const h = db().prepare("SELECT household_id h, user_id u FROM members WHERE id=?").get(r.member_id) as { h: string; u: string };
  audit({ householdId: h.h, userId: h.u, action: "email.confirmed" });
}
export function unsubscribe(token: string) {
  const r = token.length >= 20 ? row(token) : undefined;
  if (!r) throw new EmailError("This link is not valid any more. Sign in and turn emails off from Alerts.");
  db().prepare("DELETE FROM email_prefs WHERE member_id=?").run(r.member_id);
}
export function turnOffEmail(ctx: Ctx) { db().prepare("DELETE FROM email_prefs WHERE member_id=?").run(ctx.memberId); }

/** The email body. The summary never names accounts or amounts, because email is not a private channel. */
export function digestText(name: string, alerts: { level: string; title: string; detail: string }[], detail: Detail, unsubUrl: string): { subject: string; text: string } {
  const att = alerts.filter((a) => a.level === "attention").length, heads = alerts.length - att;
  const counts = [att ? `${att} need${att === 1 ? "s" : ""} attention` : "", heads ? `${heads} heads-up${heads === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
  const body = detail === "details" ? alerts.map((a) => `- ${a.title}. ${a.detail}`).join("\n") : "Open Hearth to see what they are.";
  return {
    subject: `Hearth: ${counts}`,
    text: `Hello ${name},\n\nYou have ${alerts.length} thing${alerts.length === 1 ? "" : "s"} to look at in Hearth: ${counts}.\n\n${body}\n\nOpen Hearth: ${appUrl()}/alerts\n\nYou get this email only when something needs a look, and not again for the same things within a week.\nStop these emails: ${unsubUrl}\n`,
  };
}

/** Called once a day by the server's scheduler. Sends only to confirmed addresses, only when there is something new, at most once a day. */
export async function sendDigests(mailer: Mailer, now = new Date()) {
  const rows = db().prepare("SELECT p.member_id, p.detail, p.address, p.last_sent_on, p.last_keys_hash, p.token_hash, m.user_id FROM email_prefs p JOIN members m ON m.id=p.member_id WHERE p.status='active'").all() as
    { member_id: string; detail: Detail; address: string; last_sent_on: string | null; last_keys_hash: string | null; token_hash: string; user_id: string }[];
  let sent = 0, skipped = 0, failed = 0;
  for (const p of rows) {
    try {
      const u = db().prepare("SELECT id, display_name, email FROM users WHERE id=?").get(p.user_id) as { id: string; display_name: string; email: string } | undefined;
      const ctx = u ? contextForUser(u) : null;
      if (!ctx || ctx.memberId !== p.member_id) { skipped++; continue; }
      const today = todayIn(ctx.household.time_zone, now);
      if (p.last_sent_on === today) { skipped++; continue; }
      const alerts = alertsFor(ctx, today);
      const keysHash = sha(alerts.map((a) => a.key).sort().join("|"));
      const recentSame = p.last_keys_hash === keysHash && p.last_sent_on && p.last_sent_on > addDays(today, -REPEAT_AFTER_DAYS);
      if (alerts.length === 0 || recentSame) { skipped++; continue; }
      // The unsubscribe link needs the raw token, which is not stored. A fresh token replaces it each send, so old links stop working.
      const token = crypto.randomBytes(32).toString("base64url");
      const { subject, text } = digestText(ctx.userName, alerts, p.detail, `${appUrl()}/email/unsubscribe?t=${token}`);
      db().prepare("UPDATE email_prefs SET token_hash=? WHERE member_id=?").run(sha(token), p.member_id);
      await mailer.send({ to: p.address, subject, text, headers: { "List-Unsubscribe": `<${appUrl()}/email/unsubscribe?t=${token}>` } });
      db().prepare("UPDATE email_prefs SET last_sent_on=?, last_keys_hash=? WHERE member_id=?").run(today, keysHash, p.member_id); // only after it went out, so a failed send is retried next run
      sent++;
    } catch { failed++; }
  }
  return { sent, skipped, failed };
}

/** Constant-time check of the scheduler's secret. */
export function cronAuthorized(header: string | null, secret = process.env.CRON_SECRET): boolean {
  if (!secret || secret.length < 16 || !header?.startsWith("Bearer ")) return false;
  const a = Buffer.from(sha(header.slice(7))), b = Buffer.from(sha(secret));
  return crypto.timingSafeEqual(a, b);
}
