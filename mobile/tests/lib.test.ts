import { describe, it, expect } from "vitest";
import { formatMoney, cleanAmount } from "../src/lib/money";
import { normalizeServerUrl } from "../src/lib/server-url";
import { createApi, ApiError, type QuickEntry } from "../src/lib/api";
import { flush, enqueue, emptyQueue, retryFailed, dismissFailed, newRef } from "../src/lib/queue";
import { isISODate, friendlyDate } from "../src/lib/dates";

describe("money", () => {
  it("formats minor units and parses typed amounts", () => {
    expect(formatMoney(123456, "INR", "en-IN")).toMatch(/1,234\.56/); expect(formatMoney(500, "JPY", "en-US")).toMatch(/500/);
    expect(cleanAmount("₹ 1,234.50")).toBe("1234.50"); expect(cleanAmount("12")).toBe("12");
    for (const bad of ["", "0", "-5", "1.234", "abc", "1e5", "12.", ".5"]) expect(cleanAmount(bad), bad).toBeNull();
  });
});
describe("server address", () => {
  it("needs https except on the home network, and never accepts a password in the address", () => {
    expect(normalizeServerUrl("hearth.example.com")).toEqual({ ok: true, url: "https://hearth.example.com", insecure: false });
    expect(normalizeServerUrl("https://hearth.example.com/some/path?x=1")).toMatchObject({ ok: true, url: "https://hearth.example.com" });
    expect(normalizeServerUrl("http://192.168.1.5:3000")).toEqual({ ok: true, url: "http://192.168.1.5:3000", insecure: true });
    for (const bad of ["http://hearth.example.com", "ftp://x.com", "", "https://u:p@x.com", "http://8.8.8.8"]) expect(normalizeServerUrl(bad).ok, bad).toBe(false);
  });
});
const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
describe("api client", () => {
  it("sends the token as a header only, never in the address", async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const api = createApi({ baseUrl: "https://h.example.com/", token: "tok_secret_123456789012" }, { fetch: (async (u: string, i: RequestInit) => { seen = { url: u, init: i }; return res(200, { ok: true }); }) as any });
    await api.summary(); expect(seen!.url).toBe("https://h.example.com/api/mobile/summary"); expect(seen!.url).not.toContain("tok_secret"); expect((seen!.init.headers as any).authorization).toBe("Bearer tok_secret_123456789012");
  });
  it("login sends no token; errors become plain messages; offline and signed-out are recognisable", async () => {
    let auth: any = "unset";
    const login = createApi(null, { baseUrl: "https://h", fetch: (async (_u: string, i: RequestInit) => { auth = (i.headers as any).authorization; return res(401, { error: "That email and password do not match." }); }) as any });
    await expect(login.login("a@b.c", "pw", "Pixel")).rejects.toMatchObject({ message: "That email and password do not match.", status: 401 }); expect(auth).toBeUndefined();
    let out = 0; const s = { baseUrl: "https://h", token: "x".repeat(30) };
    await expect(createApi(s, { onSignedOut: () => out++, fetch: (async () => res(401, { error: "signed_out" })) as any }).summary()).rejects.toMatchObject({ status: 401 }); expect(out).toBe(1);
    await expect(createApi(s, { fetch: (async () => { throw new TypeError("Network request failed"); }) as any }).summary()).rejects.toMatchObject({ offline: true });
    await expect(createApi(s, { fetch: (async () => new Response("<html>", { status: 502 })) as any }).summary()).rejects.toThrow(/error \(502\)/);
  });
});
const entry = (d: string): QuickEntry => ({ ref: newRef(), accountId: "a", kind: "expense", amount: "10", date: "2026-12-16", description: d });
describe("offline queue", () => {
  it("refs look like uuids and differ", () => { expect(newRef()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/); expect(newRef()).not.toBe(newRef()); });
  it("keeps entries when offline, then saves them once, and a repeat send does not double count", async () => {
    const e1 = entry("one"), e2 = entry("two"); let q = enqueue(enqueue(emptyQueue(), e1), e2);
    const off = await flush(q, { quickSync: async () => { throw new ApiError("no", 0, true); } }); expect(off.offline).toBe(true); expect(off.state.pending.length).toBe(2); expect(off.saved).toBe(0);
    const ok = await flush(q, { quickSync: async (es) => ({ results: es.map((x) => ({ ref: x.ref, ok: true as const, id: "i", duplicate: false })) }) }); expect(ok.saved).toBe(2); expect(ok.state).toEqual(emptyQueue());
    const dup = await flush(q, { quickSync: async (es) => ({ results: es.map((x) => ({ ref: x.ref, ok: true as const, id: "i", duplicate: true })) }) }); expect(dup.saved).toBe(0); expect(dup.state.pending.length).toBe(0);
  });
  it("moves refused entries to failed with the reason, keeps ones with no answer, and lets them be retried or dismissed", async () => {
    const e1 = entry("bad"), e2 = entry("good"), e3 = entry("silent"); const q = [e1, e2, e3].reduce(enqueue, emptyQueue());
    const o = await flush(q, { quickSync: async () => ({ results: [{ ref: e1.ref, ok: false as const, error: "That account is no longer available to you." }, { ref: e2.ref, ok: true as const, id: "x", duplicate: false }] }) });
    expect(o.state.failed).toEqual([{ entry: e1, error: "That account is no longer available to you." }]); expect(o.state.pending).toEqual([e3]); expect(o.saved).toBe(1);
    expect(retryFailed(o.state, e1.ref).pending.map((p) => p.ref)).toEqual([e3.ref, e1.ref]); expect(dismissFailed(o.state, e1.ref).failed).toEqual([]);
  });
  it("reports being signed out and keeps the entries", async () => {
    const q = enqueue(emptyQueue(), entry("x")); const o = await flush(q, { quickSync: async () => { throw new ApiError("out", 401); } }); expect(o.signedOut).toBe(true); expect(o.state.pending.length).toBe(1);
  });
  it("sends in batches of 50", async () => {
    let calls = 0; const q = Array.from({ length: 120 }, (_, i) => entry(String(i))).reduce(enqueue, emptyQueue());
    const o = await flush(q, { quickSync: async (es) => { calls++; expect(es.length).toBeLessThanOrEqual(50); return { results: es.map((x) => ({ ref: x.ref, ok: true as const, id: "i", duplicate: false })) }; } }); expect(calls).toBe(3); expect(o.saved).toBe(120);
  });
});
describe("dates", () => { it("validates and words dates", () => { expect(isISODate("2026-02-30")).toBe(false); expect(isISODate("2026-12-16")).toBe(true); expect(friendlyDate("2026-12-16", "2026-12-16")).toBe("Today"); expect(friendlyDate("2026-12-15", "2026-12-16")).toBe("Yesterday"); }); });
