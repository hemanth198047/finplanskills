import { currentUser, contextForUser } from "@/server/context";
import { reportById, runReport, reportToCsv } from "@/server/report-catalog";
import { listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/transactions";
import { resolvePeriod, first } from "@/server/period";
import { atLeast } from "@/domain/visibility";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(), ctx = user ? contextForUser(user) : null;
  if (!ctx) return new Response("Sign in first", { status: 401 });
  const def = reportById((await params).id);
  if (!def) return new Response("Not found", { status: 404 });
  const sp = Object.fromEntries(new URL(req.url).searchParams), { today, period } = resolvePeriod(sp, ctx.household.time_zone, "year");
  const accountId = def.filters?.includes("account") && listAccounts(ctx).some((a) => atLeast(a.level, "details") && !a.redacted && a.id === first(sp.account)) ? sp.account : undefined;
  const categoryId = def.filters?.includes("category") && listCategories(ctx).some((c) => c.id === first(sp.cat)) ? sp.cat : undefined;
  const csv = reportToCsv(runReport(ctx, def.id, { period, today, accountId, categoryId }));
  return new Response("﻿" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="hearth-${def.id}-${period.start}.csv"`, "Cache-Control": "no-store" } });
}
