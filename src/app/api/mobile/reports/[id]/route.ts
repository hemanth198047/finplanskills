import { mobileReport } from "@/server/mobile";
import { authed, json } from "../../_h";
export const dynamic = "force-dynamic";
export const GET = (req: Request, c: { params: Promise<{ id: string }> }) => authed(req, async (ctx) => json(mobileReport(ctx, (await c.params).id, new URL(req.url).searchParams.get("p"))));
