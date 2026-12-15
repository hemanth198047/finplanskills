import { currentUser, contextForUser } from "@/server/context";
import { exportData, recordExport } from "@/server/data";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser(); const ctx = user ? contextForUser(user) : null;
  if (!ctx) return new Response("Please sign in.", { status: 401, headers: { "Cache-Control": "no-store" } });
  recordExport(ctx, "full export");
  return new Response(JSON.stringify(exportData(ctx), null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="hearth-export.json"', "Cache-Control": "no-store" } });
}
