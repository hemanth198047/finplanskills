import { quickContext } from "@/server/quick";
import { authed, json } from "../_h";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => authed(req, (ctx) => json(quickContext(ctx)));
