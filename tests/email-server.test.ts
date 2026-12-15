import { describe, it, expect, beforeAll } from "vitest";

process.env.DATABASE_PATH = ":memory:";
process.env.APP_URL = "https://hearth.test";
let S: any, n = 0;
beforeAll(async () => { S = { e: await import("@/server/email"), m: await import("@/server/mailer"), h: await import("@/server/households"), b: await import("@/server/bills"), a: await import("@/server/accounts"), ctx: await import("@/server/context"), db: await import("@/server/db") }; });
function family() {
  n++; const uid = S.db.newId();
  S.db.db().prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `e${n}@example.com`, `U${n}`, "x", S.db.nowIso());
  S.h.createHousehold(uid, `U${n}`, { name: `F${n}`, currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: `U${n}`, email: `e${n}@example.com` });
}
const outbox: any[] = [];
const mailer = { send: async (m: any) => { outbox.push(m); } };
const tokenFrom = (m: any) => /t=([A-Za-z0-9_-]+)/.exec(m.text)![1];
function overdueBill(ctx: any, name = "Electricity") { S.b.createBill(ctx, { name, kind: "bill", amountMinor: 123_400, estimate: false, accountId: null, categoryId: null, frequency: "monthly", startDate: "2026-11-01", endDate: null, remindDays: 3, visibility: "household", notes: null, direction: "out" }); }
const NOW = new Date("2026-12-15T06:00:00Z");

describe("email reminders", () => {
  it("is off without server settings, and refuses to start", async () => {
    expect(S.m.emailConfigured({})).toBe(false); expect(S.m.smtpMailer({})).toBeNull();
    expect(S.m.emailConfigured({ EMAIL_SMTP_URL: "x", EMAIL_FROM: "y", APP_URL: "z", CRON_SECRET: "w" } as any)).toBe(true);
    await expect(S.e.requestEmail(family(), "summary", null)).rejects.toThrow(/not set up/);
  });
  it("sends nothing until the confirmation link is used, and the link works once", async () => {
    const ctx = family(); overdueBill(ctx); outbox.length = 0;
    await S.e.requestEmail(ctx, "summary", mailer);
    expect(outbox).toHaveLength(1); expect(outbox[0].to).toBe(ctx.email); expect(outbox[0].text).toContain("https://hearth.test/email/confirm?t=");
    expect(S.e.getEmailPrefs(ctx).status).toBe("pending");
    expect(await S.e.sendDigests(mailer, NOW)).toMatchObject({ sent: 0 }); expect(outbox).toHaveLength(1); // pending is not sent to
    S.e.confirmEmail(tokenFrom(outbox[0]));
    expect(S.e.getEmailPrefs(ctx).status).toBe("active");
    expect(() => S.e.confirmEmail("not-a-real-token-at-all-xxxx")).toThrow(/not valid/);
  });
  it("summary emails say counts only: no names, accounts or amounts", async () => {
    const ctx = family(); overdueBill(ctx, "Secret Landlord Rent"); outbox.length = 0;
    await S.e.requestEmail(ctx, "summary", mailer); S.e.confirmEmail(tokenFrom(outbox[0])); outbox.length = 0;
    const r = await S.e.sendDigests(mailer, NOW); expect(r.sent).toBeGreaterThanOrEqual(1);
    const mine = outbox.find((m) => m.to === ctx.email)!;
    expect(mine.text).toMatch(/need.* attention/); expect(mine.text).not.toMatch(/Secret Landlord|1,234|₹|Rent/);
    expect(mine.text).toContain("/email/unsubscribe?t="); expect(mine.headers["List-Unsubscribe"]).toContain("/email/unsubscribe?t=");
  });
  it("detail emails list alerts; the person chose that", async () => {
    const ctx = family(); overdueBill(ctx, "Gas bill"); outbox.length = 0;
    await S.e.requestEmail(ctx, "details", mailer); S.e.confirmEmail(tokenFrom(outbox[0])); outbox.length = 0;
    await S.e.sendDigests(mailer, NOW);
    expect(outbox.find((m) => m.to === ctx.email)!.text).toMatch(/overdue/i);
  });
  it("does not nag: once a day, not the same set again within a week, but again after a week or when something new appears", async () => {
    const ctx = family(); overdueBill(ctx); outbox.length = 0;
    await S.e.requestEmail(ctx, "summary", mailer); S.e.confirmEmail(tokenFrom(outbox[0])); outbox.length = 0;
    const count = async (d: Date) => { const b = outbox.length; await S.e.sendDigests(mailer, d); return outbox.filter((m, i) => i >= b && m.to === ctx.email).length; };
    expect(await count(NOW)).toBe(1); expect(await count(NOW)).toBe(0);
    expect(await count(new Date("2026-12-17T06:00:00Z"))).toBe(0);
    overdueBill(ctx, "Water"); // bills-overdue key is the same; a different alert set is needed
    expect(await count(new Date("2026-12-23T06:00:00Z"))).toBe(1);
  });
  it("sends nothing when there is nothing to say", async () => {
    const ctx = family(); outbox.length = 0;
    await S.e.requestEmail(ctx, "summary", mailer); S.e.confirmEmail(tokenFrom(outbox[0])); outbox.length = 0;
    await S.e.sendDigests(mailer, NOW); expect(outbox.filter((m) => m.to === ctx.email)).toHaveLength(0);
  });
  it("unsubscribe link removes the person; old links stop working after a new email", async () => {
    const ctx = family(); overdueBill(ctx); outbox.length = 0;
    await S.e.requestEmail(ctx, "summary", mailer); S.e.confirmEmail(tokenFrom(outbox[0])); outbox.length = 0;
    await S.e.sendDigests(mailer, NOW);
    const t = tokenFrom(outbox.find((m) => m.to === ctx.email)!);
    expect(S.e.tokenKnown(t)).toBe("active"); S.e.unsubscribe(t);
    expect(S.e.getEmailPrefs(ctx).status).toBe("off"); expect(() => S.e.unsubscribe(t)).toThrow(/not valid/);
  });
  it("limits confirmation emails per day, and a failed send is retried the next run", async () => {
    const ctx = family(); outbox.length = 0;
    for (let i = 0; i < 3; i++) await S.e.requestEmail(ctx, "summary", mailer);
    await expect(S.e.requestEmail(ctx, "summary", mailer)).rejects.toThrow(/few times today/);
    S.e.confirmEmail(tokenFrom(outbox[outbox.length - 1])); overdueBill(ctx);
    let fail = true; const flaky = { send: async (m: any) => { if (fail) throw new Error("smtp down"); outbox.push(m); } };
    expect(await S.e.sendDigests(flaky, NOW)).toMatchObject({ sent: 0 }); fail = false;
    const before = outbox.length; await S.e.sendDigests(flaky, NOW); expect(outbox.length).toBeGreaterThan(before);
  });
  it("the scheduler endpoint secret is checked", () => {
    const s = "a-long-random-secret-value-1234";
    expect(S.e.cronAuthorized(`Bearer ${s}`, s)).toBe(true);
    for (const bad of [null, "", "Bearer wrong", s, `bearer ${s}`]) expect(S.e.cronAuthorized(bad, s)).toBe(false);
    expect(S.e.cronAuthorized(`Bearer short`, "short")).toBe(false); // weak or missing secrets never authorise
    expect(S.e.cronAuthorized("Bearer x", undefined)).toBe(false);
  });
  it("deleting the member removes the preference", async () => {
    const ctx = family(); outbox.length = 0; await S.e.requestEmail(ctx, "summary", mailer);
    S.db.db().prepare("DELETE FROM members WHERE id=?").run(ctx.memberId);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM email_prefs WHERE member_id=?").get(ctx.memberId).c).toBe(0);
  });
});
