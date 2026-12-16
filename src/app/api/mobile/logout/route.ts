import { mobileLogout } from "@/server/mobile";
import { json } from "../_h";
export const dynamic = "force-dynamic";
export async function POST(req: Request) { mobileLogout(req); return json({ ok: true }); }
