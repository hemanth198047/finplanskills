import { describe, it, expect, beforeAll } from "vitest";
process.env.DATABASE_PATH = ":memory:";

let S: any, n = 0;
beforeAll(async () => { S = { m: await import("@/server/mobile"), auth: await import("@/server/auth"), h: await import("@/server/households"), a: await import("@/server/accounts"), t: await import("@/server/transactions"), ctx: await import("@/server/context"), db: await import("@/server/db"),
  login: await import("@/app/api/mobile/login/route"), summary: await import("@/app/api/mobile/summary/route"), activity: await import("@/app/api/mobile/activity/route"), qc: await import("@/app/api/mobile/quick-context/route"), qs: await import("@/app/api/mobile/quick-sync/route"), rep: await import("@/app/api/mobile/reports/[id]/route"), replist: await import("@/app/api/mobile/reports/route"), logout: await import("@/app/api/mobile/logout/route") }; });
const PW = "a-good-long-password";
function user(withHousehold = true, hid?: string) {
  const email = `mb${++n}@example.com`, uid = S.auth.createUser(email, "Mobile Person", PW);
  if (hid) S.db.db().prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)").run(S.db.newId(), hid, uid, "Partner", "adult", "#000", S.db.nowIso());
  else if (withHousehold) S.h.createHousehold(uid, "Mobile Person", { name: "F", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return { email, uid };
}
const post = (route: any, url: string, body: unknown, token?: string) => route.POST(new Request(`http://x${url}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }));
const get = (route: any, url: string, token?: string, params?: any) => route.GET(new Request(`http://x${url}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }), params);
async function signIn(email: string, deviceName = "Pixel") { const r = await post(S.login, "/api/mobile/login", { email, password: PW, deviceName }); return { status: r.status, body: await r.json() }; }

describe("mobile API", () => {
  it("signs in with the same rules as the website, stores only a hash, and never says which part was wrong", async () => {
    const { email } = user();
    const bad = await signIn("nobody@example.com"), badPw = await post(S.login, "/api/mobile/login", { email, password: "wrong-password-1", deviceName: "x" });
    expect(bad.status).toBe(401); expect(badPw.status).toBe(401); expect(bad.body.error).toBe((await badPw.json()).error);
    const ok = await signIn(email, "My <script>Pixel 8");
    expect(ok.status).toBe(200); expect(ok.body.token.length).toBeGreaterThan(30); expect(ok.body.household.currency).toBe("INR");
    const rows = JSON.stringify(S.db.db().prepare("SELECT * FROM device_tokens").all()); expect(rows).not.toContain(ok.body.token); expect(rows).toContain("My scriptPixel 8");
  });
  it("is locked out after too many wrong passwords, like the website", async () => {
    const { email } = user(); for (let i = 0; i < 8; i++) await post(S.login, "/api/mobile/login", { email, password: "wrong-password-1" });
    const r = await post(S.login, "/api/mobile/login", { email, password: PW }); expect(r.status).toBe(429);
  });
  it("refuses a person with no household yet, and non-JSON bodies", async () => {
    const { email } = user(false); expect((await signIn(email)).status).toBe(409);
    const r = await S.login.POST(new Request("http://x/api/mobile/login", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" })); expect(r.status).toBe(415);
  });
  it("every data route needs a valid token; logout and revoke end it; expired tokens stop working", async () => {
    const { email, uid } = user(); const { body } = await signIn(email), t = body.token;
    for (const [route, url, p] of [[S.summary, "/api/mobile/summary"], [S.activity, "/api/mobile/activity"], [S.qc, "/api/mobile/quick-context"], [S.replist, "/api/mobile/reports"], [S.rep, "/api/mobile/reports/net-worth", { params: Promise.resolve({ id: "net-worth" }) }]] as any[]) {
      expect((await get(route, url, undefined, p)).status, url).toBe(401); expect((await get(route, url, "not-a-real-token-aaaaaaaaaaaa", p)).status, url).toBe(401); expect((await get(route, url, t, p)).status, url).toBe(200);
    }
    S.db.db().prepare("UPDATE device_tokens SET expires_at='2020-01-01T00:00:00.000Z' WHERE user_id=?").run(uid); expect((await get(S.summary, "/api/mobile/summary", t)).status).toBe(401);
    const b2 = (await signIn(email)).body.token; expect((await post(S.logout, "/api/mobile/logout", {}, b2)).status).toBe(200); expect((await get(S.summary, "/api/mobile/summary", b2)).status).toBe(401);
    const b3 = (await signIn(email)).body.token, dev = S.m.listDevices(uid); S.m.revokeDevice(uid, dev[0].id); expect((await get(S.summary, "/api/mobile/summary", b3)).status).toBe(401);
  });
  it("keeps at most 10 phones per person, dropping the oldest", async () => {
    const { email, uid } = user(); for (let i = 0; i < 12; i++) await signIn(email, `Phone ${i}`);
    expect(S.m.listDevices(uid).length).toBe(10);
  });
  it("summary, activity, reports and quick entry work, and respect what this person may see", async () => {
    const { email, uid } = user(), ctx = S.ctx.contextForUser({ id: uid, display_name: "x", email });
    const shared = S.a.createAccount(ctx, { name: "Joint", kind: "bank", currency: "INR", openingBalanceMinor: 500_000, openingDate: "2026-01-01", visibility: "shared_details" });
    const priv = S.a.createAccount(ctx, { name: "Hidden Pot", kind: "bank", currency: "INR", openingBalanceMinor: 7_770_000, openingDate: "2026-01-01", visibility: "private" });
    const today = S.db.db() && (await import("@/domain/dates")).todayIn("Asia/Kolkata");
    S.t.createTransaction(ctx, { accountId: shared, kind: "expense", amountMinor: 12_300, date: today, description: "Visible lunch", categoryId: null, scope: "shared" });
    S.t.createTransaction(ctx, { accountId: priv, kind: "expense", amountMinor: 99_900, date: today, description: "SecretPurchase", categoryId: null, scope: "personal" });
    const owner = (await signIn(email)).body.token, partner = user(true, ctx.household.id), pt = (await signIn(partner.email)).body.token;
    const os = await (await get(S.summary, "/api/mobile/summary", owner)).json(); expect(os.accounts.map((a: any) => a.name).sort()).toEqual(["Hidden Pot", "Joint"]);
    const ps = await (await get(S.summary, "/api/mobile/summary", pt)).json(), pa = await (await get(S.activity, "/api/mobile/activity?limit=50", pt)).json();
    const all = JSON.stringify([ps, pa, await (await get(S.rep, "/api/mobile/reports/spending-by-category?p=year", pt, { params: Promise.resolve({ id: "spending-by-category" }) })).json()]);
    expect(all).not.toMatch(/Hidden Pot|SecretPurchase|99900|7770000/); expect(all).toContain("Visible lunch");
    expect((await get(S.rep, "/api/mobile/reports/nope", pt, { params: Promise.resolve({ id: "nope" }) })).status).toBe(404);
    // quick entry: saved once, repeated sends do not double up, and a private account of someone else is refused
    const qc = await (await get(S.qc, "/api/mobile/quick-context", pt)).json(); expect(qc.accounts.map((a: any) => a.name)).not.toContain("Hidden Pot");
    const ref = crypto.randomUUID(), entry = { ref, accountId: shared, kind: "expense", amount: "45.50", date: today, description: "Auto fare" };
    S.a.updateAccountSharing(ctx, shared, "shared_details", [{ memberId: S.ctx.contextForUser({ id: partner.uid, display_name: "x", email: partner.email }).memberId, level: "edit" }]);
    const r1 = await (await post(S.qs, "/api/mobile/quick-sync", { entries: [entry] }, pt)).json(); const r2 = await (await post(S.qs, "/api/mobile/quick-sync", { entries: [entry] }, pt)).json();
    expect(r2.results[0]).toMatchObject({ ok: true, duplicate: true }); expect(r1.results[0]).toMatchObject({ ok: true, duplicate: false });
    const bad = await (await post(S.qs, "/api/mobile/quick-sync", { entries: [{ ...entry, ref: crypto.randomUUID(), accountId: priv }] }, pt)).json(); expect(bad.results[0].ok).toBe(false);
  });
});
