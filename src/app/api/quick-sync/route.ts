import { currentUser, contextForUser } from "@/server/context";
import { syncQuickEntries } from "@/server/quick";

export const dynamic = "force-dynamic";
const H = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  // Same-origin JSON only: a form on another site cannot send this request with the person's cookie.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return Response.json({ error: "forbidden" }, { status: 403, headers: H });
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return Response.json({ error: "unsupported" }, { status: 415, headers: H });
  const user = await currentUser(); const ctx = user ? contextForUser(user) : null;
  if (!ctx) return Response.json({ error: "signed_out" }, { status: 401, headers: H });
  const text = await req.text();
  if (text.length > 100_000) return Response.json({ error: "too_large" }, { status: 413, headers: H });
  let body: { userId?: string; entries?: unknown };
  try { body = JSON.parse(text); } catch { return Response.json({ error: "bad_json" }, { status: 400, headers: H }); }
  if (body.userId !== ctx.userId) return Response.json({ error: "wrong_user" }, { status: 409, headers: H }); // entries belong to someone else who used this device
  try { return Response.json({ results: syncQuickEntries(ctx, body.entries) }, { headers: H }); }
  catch (e) { return Response.json({ error: e instanceof Error ? e.message : "failed" }, { status: 400, headers: H }); }
}
