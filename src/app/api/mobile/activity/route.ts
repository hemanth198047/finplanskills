import { mobileActivity } from "@/server/mobile";
import { authed, json } from "../_h";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => authed(req, (ctx) => { const u = new URL(req.url); return json(mobileActivity(ctx, { before: u.searchParams.get("before"), limit: Number(u.searchParams.get("limit")) || 30 })); });
