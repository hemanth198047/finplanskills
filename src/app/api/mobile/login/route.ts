import { mobileLogin, MobileError } from "@/server/mobile";
import { json } from "../_h";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "unsupported" }, 415);
  const text = await req.text(); if (text.length > 5_000) return json({ error: "too_large" }, 413);
  let b: { email?: unknown; password?: unknown; deviceName?: unknown };
  try { b = JSON.parse(text); } catch { return json({ error: "bad_json" }, 400); }
  try { return json(mobileLogin(String(b.email ?? ""), String(b.password ?? ""), String(b.deviceName ?? ""))); }
  catch (e) { return e instanceof MobileError ? json({ error: e.message }, e.status) : json({ error: "Something went wrong." }, 500); }
}
