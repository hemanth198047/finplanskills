import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { checkAiUrl, isPrivateHost } from "@/domain/ai-url";

process.env.DATABASE_PATH = ":memory:";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
const dnsResult = vi.hoisted(() => ({ addrs: [{ address: "93.184.216.34" }] }));
vi.mock("node:dns/promises", () => ({ lookup: async () => dnsResult.addrs }));

describe("provider address checks (pure)", () => {
  it("accepts public https, refuses everything else", () => {
    expect(checkAiUrl("https://api.example.com/v1/chat/completions").ok).toBe(true);
    for (const bad of ["http://api.example.com/x", "https://localhost/x", "https://127.0.0.1/x", "https://10.1.2.3/x", "https://192.168.0.5/x", "https://172.20.0.1/x", "https://169.254.169.254/latest", "https://[::1]/x", "https://[fd00::1]/x", "https://intranet/x", "https://box.local/x", "https://u:p@api.example.com/x", "https://api.example.com/x?key=1", "not a url", "ftp://x.com"]) expect(checkAiUrl(bad).ok, bad).toBe(false);
    expect(checkAiUrl("http://localhost:11434/v1/chat/completions", true).ok).toBe(true);
  });
  it("classifies private hosts", () => { expect(isPrivateHost("8.8.8.8")).toBe(false); expect(isPrivateHost("::ffff:10.0.0.1")).toBe(true); expect(isPrivateHost("100.64.0.1")).toBe(true); });
});

let S: any, n = 0;
beforeAll(async () => { S = { p: await import("@/server/ai-provider"), ai: await import("@/server/ai"), h: await import("@/server/households"), ctx: await import("@/server/context"), db: await import("@/server/db") }; });
afterEach(() => { S.p.setAiClient(null); delete process.env.ANTHROPIC_API_KEY; process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64"); dnsResult.addrs = [{ address: "93.184.216.34" }]; vi.restoreAllMocks(); });
function household() {
  const uid = S.db.newId(); S.db.db().prepare("INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES (?,?,?,?,?)").run(uid, `pv${++n}@example.com`, "U", "x", S.db.nowIso());
  S.h.createHousehold(uid, "U", { name: "F", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "shared" });
  return S.ctx.contextForUser({ id: uid, display_name: "U", email: "x" });
}
const KEY = "sk-test-SECRETVALUE-9876";
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("AI provider settings", () => {
  it("stores the key encrypted, never returns it, and shows only the last 4", () => {
    const ctx = household(); S.p.saveProvider(ctx, { provider: "openai", model: "some-model", baseUrl: "", key: KEY });
    const raw = JSON.stringify(S.db.db().prepare("SELECT * FROM ai_provider WHERE household_id=?").get(ctx.household.id));
    expect(raw).not.toContain("SECRETVALUE"); expect(raw).toContain("9876");
    expect(JSON.stringify(S.p.providerView(ctx.household.id))).not.toContain("SECRETVALUE");
    expect(S.p.providerView(ctx.household.id)).toMatchObject({ provider: "openai", model: "some-model", keyHint: "9876", source: "household" });
    const audit = JSON.stringify(S.db.db().prepare("SELECT * FROM audit_events").all()); expect(audit).not.toContain("SECRETVALUE");
  });
  it("blank key on update keeps the saved key; changing provider works", () => {
    const ctx = household(); S.p.saveProvider(ctx, { provider: "anthropic", model: "", baseUrl: "", key: KEY });
    S.p.saveProvider(ctx, { provider: "anthropic", model: "m1", baseUrl: "", key: "" });
    expect(S.p.resolveConfig(ctx.household.id)).toMatchObject({ provider: "anthropic", model: "m1", key: KEY });
    // a saved key is never carried over to a different provider
    expect(() => S.p.saveProvider(ctx, { provider: "openai", model: "m1", baseUrl: "", key: "" })).toThrow(/Paste/);
  });
  it("only adults; needs the server encryption key; validates fields", () => {
    const ctx = household(), kid = household(); S.db.db().prepare("UPDATE members SET role='child' WHERE id=?").run(kid.memberId);
    const kidCtx = S.ctx.contextForUser({ id: kid.userId, display_name: "U", email: "x" });
    expect(() => S.p.saveProvider(kidCtx, { provider: "anthropic", model: "", baseUrl: "", key: KEY })).toThrow(/Only adults/);
    expect(() => S.p.removeProvider(kidCtx)).toThrow(/Only adults/);
    process.env.TOKEN_ENCRYPTION_KEY = ""; expect(() => S.p.saveProvider(ctx, { provider: "anthropic", model: "", baseUrl: "", key: KEY })).toThrow(/encryption key/); process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    expect(() => S.p.saveProvider(ctx, { provider: "nope", model: "", baseUrl: "", key: KEY })).toThrow(/Choose a provider/);
    expect(() => S.p.saveProvider(ctx, { provider: "openai", model: "", baseUrl: "", key: KEY })).toThrow(/model name/);
    expect(() => S.p.saveProvider(ctx, { provider: "anthropic", model: "bad model!", baseUrl: "", key: KEY })).toThrow(/model name looks wrong/);
    expect(() => S.p.saveProvider(ctx, { provider: "anthropic", model: "", baseUrl: "", key: "" })).toThrow(/Paste/);
    expect(() => S.p.saveProvider(ctx, { provider: "anthropic", model: "", baseUrl: "", key: "a b c d e f g h" })).toThrow(/does not look like/);
    expect(() => S.p.saveProvider(ctx, { provider: "custom", model: "m", baseUrl: "https://127.0.0.1/v1", key: KEY })).toThrow(/private or local/);
    expect(() => S.p.saveProvider(ctx, { provider: "custom", model: "m", baseUrl: "http://example.com/v1", key: KEY })).toThrow(/https/);
  });
  it("uses the household's provider over the server's, with each provider's request format, and the key only in a header", async () => {
    const ctx = household(); process.env.ANTHROPIC_API_KEY = "server-env-key-0000"; S.ai.setAiEnabled(ctx, true);
    S.p.saveProvider(ctx, { provider: "openai", model: "m-1", baseUrl: "", key: KEY });
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => ok({ choices: [{ message: { content: "OK" } }] }));
    await S.ai.testProvider(ctx);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit]; const body = JSON.parse(String(init.body));
    expect(url).toBe("https://api.openai.com/v1/chat/completions"); expect((init.headers as any).authorization).toBe(`Bearer ${KEY}`);
    expect(body.model).toBe("m-1"); expect(body.messages[0].role).toBe("system"); expect(String(init.body)).not.toContain("SECRETVALUE"); expect(init.redirect).toBe("error");
    S.p.saveProvider(ctx, { provider: "custom", model: "m-2", baseUrl: "https://llm.example.com/v1/chat/completions", key: KEY });
    await S.ai.testProvider(ctx); const [u2, i2] = spy.mock.calls[1] as [string, RequestInit]; expect(u2).toBe("https://llm.example.com/v1/chat/completions"); expect(JSON.parse(String(i2.body)).max_tokens).toBe(10);
    S.p.saveProvider(ctx, { provider: "anthropic", model: "", baseUrl: "", key: KEY });
    spy.mockImplementationOnce(async () => ok({ content: [{ type: "text", text: "OK" }] })); await S.ai.testProvider(ctx);
    const [u3, i3] = spy.mock.calls[2] as [string, RequestInit]; expect(u3).toBe("https://api.anthropic.com/v1/messages"); expect((i3.headers as any)["x-api-key"]).toBe(KEY); expect(JSON.parse(String(i3.body)).system).toBeTruthy();
  });
  it("a rejected key says so without echoing anything", async () => {
    const ctx = household(); S.p.saveProvider(ctx, { provider: "anthropic", model: "", baseUrl: "", key: KEY });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(`bad key ${KEY}`, { status: 401 }));
    const err = await S.ai.testProvider(ctx).catch((e: Error) => e); expect(err.message).toMatch(/did not accept the key/); expect(err.message).not.toContain("SECRETVALUE");
  });
  it("refuses a public-looking name that resolves to a private machine, without calling it", async () => {
    const ctx = household(); S.p.saveProvider(ctx, { provider: "custom", model: "m", baseUrl: "https://sneaky.example.com/v1", key: KEY });
    dnsResult.addrs = [{ address: "10.0.0.5" }]; const spy = vi.spyOn(globalThis, "fetch");
    await expect(S.ai.testProvider(ctx)).rejects.toThrow(/private or local/); expect(spy).not.toHaveBeenCalled();
  });
  it("removing the key switches AI off when no server key backs it up", () => {
    const ctx = household(); S.p.saveProvider(ctx, { provider: "anthropic", model: "", baseUrl: "", key: KEY }); S.ai.setAiEnabled(ctx, true);
    S.p.removeProvider(ctx); expect(S.p.providerView(ctx.household.id).source).toBe("none"); expect(S.ai.aiEnabled(ctx.household.id)).toBe(false);
  });
  it("deleting the household deletes the key", () => {
    const ctx = household(); S.p.saveProvider(ctx, { provider: "anthropic", model: "", baseUrl: "", key: KEY });
    S.db.db().prepare("DELETE FROM households WHERE id=?").run(ctx.household.id);
    expect(S.db.db().prepare("SELECT COUNT(*) c FROM ai_provider WHERE household_id=?").get(ctx.household.id).c).toBe(0);
  });
  it("Ollama: no key needed; refused on a private address unless the server allows it; talks the Ollama format", async () => {
    const ctx = household();
    expect(() => S.p.saveProvider(ctx, { provider: "ollama", model: "llama3", baseUrl: "", key: "" })).toThrow(/not allowed to reach machines on a private network/);
    expect(() => S.p.saveProvider(ctx, { provider: "ollama", model: "llama3", baseUrl: "http://192.168.1.20:11434", key: "" })).toThrow(/private network/);
    expect(() => S.p.saveProvider(ctx, { provider: "ollama", model: "", baseUrl: "https://ollama.example.com", key: "" })).toThrow(/model name/);
    S.p.saveProvider(ctx, { provider: "ollama", model: "llama3", baseUrl: "https://ollama.example.com/", key: "" });
    expect(S.p.providerView(ctx.household.id)).toMatchObject({ provider: "ollama", baseUrl: "https://ollama.example.com", keyHint: "" });
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => ok({ message: { content: "OK" } }));
    await S.ai.testProvider(ctx);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit], body = JSON.parse(String(init.body));
    expect(url).toBe("https://ollama.example.com/api/chat"); expect(body).toMatchObject({ model: "llama3", stream: false }); expect((init.headers as any).authorization).toBeUndefined();
    process.env.AI_ALLOW_PRIVATE_URLS = "1";
    try { S.p.saveProvider(ctx, { provider: "ollama", model: "llama3", baseUrl: "", key: "" }); expect(S.p.providerView(ctx.household.id).baseUrl).toBe("http://localhost:11434"); }
    finally { delete process.env.AI_ALLOW_PRIVATE_URLS; }
  });
  it("lists models for each provider, sorted, names only, and lets an adult choose one", async () => {
    const ctx = household();
    S.p.saveProvider(ctx, { provider: "ollama", model: "a", baseUrl: "https://ollama.example.com", key: "" });
    let spy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => ok({ models: [{ name: "qwen3:8b" }, { name: "llama3:latest" }, { name: "bad name" }, { name: "llama3:latest" }] }));
    expect(await S.p.listModels(ctx)).toEqual(["llama3:latest", "qwen3:8b"]); expect(spy.mock.calls[0][0]).toBe("https://ollama.example.com/api/tags");
    S.p.saveProvider(ctx, { provider: "openai", model: "m", baseUrl: "", key: KEY });
    spy.mockImplementation(async () => ok({ data: [{ id: "z-model" }, { id: "a-model" }] }));
    expect(await S.p.listModels(ctx)).toEqual(["a-model", "z-model"]); expect(spy.mock.calls.at(-1)![0]).toBe("https://api.openai.com/v1/models");
    S.p.saveProvider(ctx, { provider: "custom", model: "m", baseUrl: "https://llm.example.com/v1/chat/completions", key: KEY });
    await S.p.listModels(ctx); expect(spy.mock.calls.at(-1)![0]).toBe("https://llm.example.com/v1/models");
    spy.mockImplementation(async () => new Response("no", { status: 401 })); await expect(S.p.listModels(ctx)).rejects.toThrow(/did not accept the key/);
    S.p.setModel(ctx, "a-model"); expect(S.p.providerView(ctx.household.id).model).toBe("a-model");
    expect(() => S.p.setModel(ctx, "bad model")).toThrow(/looks wrong/);
    const kid = household(); S.db.db().prepare("UPDATE members SET role='child' WHERE id=?").run(kid.memberId);
    const kc = S.ctx.contextForUser({ id: kid.userId, display_name: "U", email: "x" });
    await expect(S.p.listModels(kc)).rejects.toThrow(/Only adults/); expect(() => S.p.setModel(kc, "x")).toThrow(/Only adults/);
    void spy;
  });
});
