import { mobileReportList } from "@/server/mobile";
import { authed, json } from "../_h";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => authed(req, () => json({ reports: mobileReportList() }));
