import { currentUser, contextForUser } from "@/server/context";
import { buildReport, reportCsv } from "@/server/reports";
import { resolvePeriod } from "@/server/period";
import { recordExport } from "@/server/data";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await currentUser(); const ctx = user ? contextForUser(user) : null;
  if (!ctx) return new Response("Please sign in.", { status: 401, headers: { "Cache-Control": "no-store" } });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const { period } = resolvePeriod(sp, ctx.household.time_zone, "year");
  recordExport(ctx, "report csv");
  return new Response(reportCsv(buildReport(ctx, period)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="hearth-report-${period.start}-${period.end}.csv"`, "Cache-Control": "no-store" } });
}
