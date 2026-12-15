import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { REPORTS, REPORT_GROUPS } from "@/server/report-catalog";
import { PageHeader } from "@/ui/bits";

export const metadata: Metadata = { title: "All reports" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireCtx();
  return (
    <>
      <PageHeader back={{ href: "/reports", label: "Reports" }} title="All reports" subtitle={`${REPORTS.length} reports, each worked out from your records with plain arithmetic. Every one can be downloaded as a spreadsheet file or printed.`} />
      <div className="space-y-6">
        {REPORT_GROUPS.map((g) => (
          <section key={g} aria-labelledby={`g-${g}`}><h2 id={`g-${g}`} className="mb-2 text-xl font-bold">{g}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
              {REPORTS.filter((r) => r.group === g).map((r) => (
                <li key={r.id}><Link href={`/reports/library/${r.id}`} className="card block h-full no-underline hover:border-violet"><span className="block font-extrabold text-ink">{r.title}</span><span className="block text-ink-soft">{r.blurb}</span></Link></li>
              ))}
            </ul></section>
        ))}
      </div>
    </>
  );
}
