import { mobileSummary } from "@/server/mobile";
import { authed, json } from "../_h";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => authed(req, (ctx) => json(mobileSummary(ctx)));
