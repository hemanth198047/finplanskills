import { syncQuickEntries } from "@/server/quick";
import { authed, json } from "../_h";
export const dynamic = "force-dynamic";
export const POST = (req: Request) => authed(req, async (ctx) => {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "unsupported" }, 415);
  const text = await req.text(); if (text.length > 100_000) return json({ error: "too_large" }, 413);
  let b: { entries?: unknown }; try { b = JSON.parse(text); } catch { return json({ error: "bad_json" }, 400); }
  try { return json({ results: syncQuickEntries(ctx, b.entries) }); } catch (e) { return json({ error: e instanceof Error ? e.message : "failed" }, 400); }
});
