import { currentUser, contextForUser } from "@/server/context";
import { buildIcs } from "@/server/bills";

export const dynamic = "force-dynamic";

/** Download of upcoming bills for the signed-in person. Needs a session, and is never cached. */
export async function GET() {
  const user = await currentUser();
  const ctx = user ? contextForUser(user) : null;
  if (!ctx) return new Response("Please sign in.", { status: 401, headers: { "Cache-Control": "no-store" } });
  return new Response(buildIcs(ctx), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="hearth-bills.ics"', "Cache-Control": "no-store" },
  });
}
