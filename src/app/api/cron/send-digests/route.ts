import { cronAuthorized, sendDigests } from "@/server/email";
import { smtpMailer } from "@/server/mailer";

export const dynamic = "force-dynamic";
const H = { "Cache-Control": "no-store" };

/** Called by the host's scheduler once a day with `Authorization: Bearer <CRON_SECRET>`. Returns counts only, never addresses. */
export async function POST(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"))) return Response.json({ error: "unauthorized" }, { status: 401, headers: H });
  const mailer = smtpMailer();
  if (!mailer) return Response.json({ error: "email_not_configured" }, { status: 503, headers: H });
  return Response.json(await sendDigests(mailer), { headers: H });
}
