import { currentUser, contextForUser } from "@/server/context";
import { quickContext } from "@/server/quick";

export const dynamic = "force-dynamic";
const H = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await currentUser(); const ctx = user ? contextForUser(user) : null;
  if (!ctx) return Response.json({ error: "signed_out" }, { status: 401, headers: H });
  return Response.json(quickContext(ctx), { headers: H });
}
