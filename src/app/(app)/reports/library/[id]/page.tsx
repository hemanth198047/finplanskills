import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { reportById, runReport } from "@/server/report-catalog";
import { listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/transactions";
import { resolvePeriod, first, type SP } from "@/server/period";
import { PageHeader } from "@/ui/bits";
import { PeriodNav } from "@/ui/period-nav";
import { PrintButton } from "@/ui/print-button";
import { ReportView } from "@/ui/report-view";
import { atLeast } from "@/domain/visibility";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> { return { title: reportById((await params).id)?.title ?? "Report" }; }

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx(), def = reportById((await params).id), sp = await searchParams;
  if (!def) notFound();
  const { today, kind, period, prev, next } = resolvePeriod(sp, ctx.household.time_zone, "year");
  const accts = listAccounts(ctx).filter((a) => atLeast(a.level, "details") && !a.redacted), cats = listCategories(ctx);
  const accountId = def.filters?.includes("account") && accts.some((a) => a.id === first(sp.account)) ? first(sp.account) : undefined;
  const categoryId = def.filters?.includes("category") && cats.some((c) => c.id === first(sp.cat)) ? first(sp.cat) : undefined;
  const r = runReport(ctx, def.id, { period, today, accountId, categoryId });
  const q = new URLSearchParams({ p: kind, d: period.start, ...(kind === "custom" ? { from: period.start, to: period.end } : {}), ...(accountId ? { account: accountId } : {}), ...(categoryId ? { cat: categoryId } : {}) }).toString();
  const extra = `${accountId ? `&account=${accountId}` : ""}${categoryId ? `&cat=${categoryId}` : ""}`;
  return (
    <>
      <PageHeader back={{ href: "/reports/library", label: "All reports" }} title={def.title} subtitle={r.periodLabel ?? def.blurb} action={<span className="flex flex-wrap gap-2 print:hidden"><PrintButton /><a href={`/reports/library/${def.id}/export.csv?${q}`} className="btn btn-secondary btn-small" download>Download CSV</a></span>} />
      {def.usesPeriod && <div className="print:hidden"><PeriodNav base={`/reports/library/${def.id}`} kind={kind} period={period} prev={prev} next={next} locale={ctx.household.locale} extra={extra} /></div>}
      {def.filters && (
        <form method="get" className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
          <input type="hidden" name="p" value={kind} /><input type="hidden" name="d" value={period.start} />{kind === "custom" && <><input type="hidden" name="from" value={period.start} /><input type="hidden" name="to" value={period.end} /></>}
          {def.filters.includes("account") && <div><label className="label" htmlFor="account">Account</label><select id="account" name="account" className="input" defaultValue={accountId ?? ""}><option value="">All accounts</option>{accts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>}
          {def.filters.includes("category") && <div><label className="label" htmlFor="cat">Category</label><select id="cat" name="cat" className="input" defaultValue={categoryId ?? ""}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select></div>}
          <button className="btn btn-secondary">Apply</button>
        </form>
      )}
      <ReportView r={r} locale={ctx.household.locale} />
    </>
  );
}
