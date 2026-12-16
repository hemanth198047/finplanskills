import { MobileError, ctxForRequest } from "@/server/mobile";
import type { Ctx } from "@/server/context";
export const H = { "Cache-Control": "no-store" };
export const json = (b: unknown, status = 200) => Response.json(b, { status, headers: H });
/** Runs a handler for a signed-in phone. Errors come back as plain messages, never stack traces. */
export async function authed(req: Request, fn: (ctx: Ctx) => Response | Promise<Response>): Promise<Response> {
  const ctx = ctxForRequest(req);
  if (!ctx) return json({ error: "signed_out" }, 401);
  try { return await fn(ctx); } catch (e) { return e instanceof MobileError ? json({ error: e.message }, e.status) : json({ error: "Something went wrong." }, 500); }
}
