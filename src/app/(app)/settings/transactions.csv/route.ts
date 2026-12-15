import { currentUser, contextForUser } from "@/server/context";
import { transactionsCsv, recordExport } from "@/server/data";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser(); const ctx = user ? contextForUser(user) : null;
  if (!ctx) return new Response("Please sign in.", { status: 401, headers: { "Cache-Control": "no-store" } });
  recordExport(ctx, "transactions csv");
  return new Response(transactionsCsv(ctx), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="hearth-transactions.csv"', "Cache-Control": "no-store" } });
}
