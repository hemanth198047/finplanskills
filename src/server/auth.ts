import crypto from "node:crypto";
import { db, newId, nowIso } from "./db.ts";

const SESSION_DAYS = 30;
const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const hashToken = sha256;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password.normalize("NFKC"), salt, 64);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}
const DUMMY = hashPassword("not-a-real-password-for-timing");
export function verifyPassword(password: string, stored: string): boolean {
  const [alg, saltB64, hashB64] = stored.split("$");
  if (alg !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = crypto.scryptSync(password.normalize("NFKC"), Buffer.from(saltB64, "base64"), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return "Use at least 10 characters. A few random words work well.";
  if (pw.length > 200) return "That password is too long. Use 200 characters or fewer.";
  if (/^(.)\1+$/.test(pw)) return "Choose something less repetitive.";
  return null;
}

export function createUser(email: string, displayName: string, password: string) {
  const d = db();
  const id = newId();
  d.prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)")
    .run(id, email.trim().toLowerCase(), displayName.trim(), hashPassword(password), nowIso());
  return id;
}

export function findUserByEmail(email: string) {
  return db().prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase()) as
    | { id: string; email: string; display_name: string; password_hash: string } | undefined;
}

const MAX_FAILS = 8, WINDOW_MIN = 15;
export function tooManyAttempts(email: string): boolean {
  const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString();
  const r = db().prepare("SELECT COUNT(*) c FROM login_attempts WHERE email = ? AND at > ?").get(email.trim().toLowerCase(), since) as { c: number };
  return r.c >= MAX_FAILS;
}
export function recordFailedAttempt(email: string) {
  db().prepare("INSERT INTO login_attempts(email, at) VALUES (?,?)").run(email.trim().toLowerCase(), nowIso());
}
export function clearAttempts(email: string) {
  db().prepare("DELETE FROM login_attempts WHERE email = ?").run(email.trim().toLowerCase());
}

/** Returns the user id when credentials are right. Always does one password hash so timing doesn't reveal which emails exist. */
export function checkLogin(email: string, password: string): string | null {
  const u = findUserByEmail(email);
  const ok = verifyPassword(password, u?.password_hash ?? DUMMY);
  return u && ok ? u.id : null;
}

export function createSession(userId: string): { token: string; expires: Date } {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  db().prepare("INSERT INTO sessions(id,user_id,created_at,expires_at) VALUES (?,?,?,?)").run(sha256(token), userId, nowIso(), expires.toISOString());
  return { token, expires };
}
export function userForSession(token: string | undefined) {
  if (!token) return null;
  const row = db().prepare(
    "SELECT u.id, u.email, u.display_name, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?",
  ).get(sha256(token)) as { id: string; email: string; display_name: string; expires_at: string } | undefined;
  if (!row) return null;
  if (row.expires_at < nowIso()) { destroySession(token); return null; }
  return { id: row.id, email: row.email, display_name: row.display_name };
}
export function destroySession(token: string) {
  db().prepare("DELETE FROM sessions WHERE id = ?").run(sha256(token));
}
