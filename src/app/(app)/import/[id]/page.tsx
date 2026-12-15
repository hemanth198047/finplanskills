import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getReview } from "@/server/imports";
import { NotFoundError } from "@/server/accounts";
import { listCategories } from "@/server/transactions";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { Money, Notice, PageHeader } from "@/ui/bits";
import { formatDay } from "@/ui/format";
import { MappingForm, BulkSelect } from "./parts";
import { commitAction, cancelImportAction } from "@/app/actions/imports";

export const metadata: Metadata = { title: "Review import" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const sp = await searchParams;
  let r; try { r = getReview(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  if (r.status === "committed") redirect(`/import/${id}/done`);
  if (r.status !== "staged") return <Notice tone="info">This import was cancelled or has expired. Upload the file again to start over.</Notice>;
  const notice = NOTICES[first(sp.notice) ?? ""];
  const { locale } = ctx.household;
  const cats = listCategories(ctx);
  const needsMapping = r.settings.headerRow < 0 || r.settings.dateCol < 0 || (r.settings.debitCol < 0 && r.settings.creditCol < 0 && r.settings.amountCol < 0);
  const usable = r.rows.filter((x) => x.state === "new" || x.state === "maybe_manual");
  const bal = r.parse.balanceCheck;
  const lowTrust = bal && bal.checked > 0 && bal.mismatches > 0;
  const dateRange = r.rows.filter((x) => x.date).map((x) => x.date!).sort();

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader back={{ href: `/accounts/${r.accountId}`, label: r.accountName }} title="Check before saving"
        subtitle={<>From <strong>{r.filename}</strong> into <strong>{r.accountName}</strong>. Nothing is saved until you press Save below.</>} />

      <details className="card mb-5" open={needsMapping}>
        <summary className="cursor-pointer text-xl font-bold">{needsMapping ? "Tell us which column is which" : "Columns we found (tap to change)"}</summary>
        <div className="mt-3"><MappingForm id={r.id} grid={r.grid} settings={r.settings} /></div>
      </details>

      {needsMapping ? (
        <Notice tone="warn">We could not work out the columns automatically. Choose them above, then press <strong>Read again</strong>.</Notice>
      ) : (
        <>
          <section className="card mb-5" aria-labelledby="sum">
            <h2 id="sum" className="mb-2 text-2xl font-bold">What we found</h2>
            <ul className="space-y-1 text-ink-soft">
              <li><strong className="text-ink">{r.counts.new}</strong> new transaction{r.counts.new === 1 ? "" : "s"}{dateRange.length ? <> from {formatDay(dateRange[0], locale)} to {formatDay(dateRange[dateRange.length - 1], locale)}</> : null}</li>
              {r.counts.already > 0 && <li><strong className="text-ink">{r.counts.already}</strong> already imported before, so they will be skipped</li>}
              {r.counts.maybe > 0 && <li><strong className="text-ink">{r.counts.maybe}</strong> may match something you typed in by hand (same day and amount). They are unticked, so tick the ones that are separate.</li>}
              {r.counts.problems > 0 && <li><strong className="text-ink">{r.counts.problems}</strong> could not be read and will not be saved</li>}
              {r.parse.skipped > 0 && <li>{r.parse.skipped} blank, total or footer row{r.parse.skipped === 1 ? "" : "s"} ignored</li>}
            </ul>
            {bal && bal.checked > 0 && (
              <div className="mt-3">
                {bal.mismatches === 0
                  ? <Notice tone="success">The running balance in the file adds up across all {bal.checked + 1} rows. That is a good sign the columns and signs are right.</Notice>
                  : <Notice tone="warn">The running balance does not add up on {bal.mismatches} of {bal.checked} rows. The money in and out columns may be swapped, or a column is wrong. Check the mapping above before saving.</Notice>}
              </div>
            )}
            {r.tooMany && <Notice tone="warn">This file has more than 2,000 rows. Only the first 2,000 are shown. Import the rest in a second, shorter file.</Notice>}
          </section>

          {r.fromPdf && <div className="mb-5"><Notice tone="warn">This was read from a PDF. PDF layouts vary and text can land in the wrong column, so check the dates, amounts and signs below against your statement. The running-balance check above is your best signal.</Notice></div>}
          <form action={commitAction}>
            <input type="hidden" name="id" value={r.id} />
            <section className="card mb-5" aria-labelledby="rows">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 id="rows" className="text-2xl font-bold">Transactions</h2>
                <BulkSelect />
              </div>
              <div className="overflow-x-auto">
                <table className="data">
                  <caption className="sr-only">Transactions found in the file</caption>
                  <thead><tr><th scope="col">Save</th><th scope="col">Date</th><th scope="col">Description</th><th scope="col" className="text-right">Amount</th><th scope="col">Category</th></tr></thead>
                  <tbody>
                    {r.rows.map((x) => (
                      <tr key={x.index} className={x.state === "problem" ? "bg-coral-wash/50" : x.state === "already_imported" ? "opacity-60" : ""}>
                        <td>
                          {x.state === "problem" || x.state === "already_imported"
                            ? <span className="text-sm font-bold text-ink-soft">{x.state === "problem" ? "Can’t read" : "Already in"}</span>
                            : <><input type="checkbox" name={`inc_${x.index}`} defaultChecked={x.state === "new"} className="size-5 accent-[var(--color-violet)]" aria-label={`Save ${x.description || "row"} on ${x.date}`} /></>}
                        </td>
                        <td className="whitespace-nowrap">{x.date ? formatDay(x.date, locale, { day: "numeric", month: "short" }) : "?"}</td>
                        <td className="min-w-48">{x.description || "(no description)"}{x.problems.length > 0 && <span className="block text-sm text-coral-deep">{x.problems[0]}</span>}{x.state === "maybe_manual" && <span className="block text-sm font-bold text-[#7a4d00]">May match an entry you added</span>}</td>
                        <td className="text-right whitespace-nowrap">{x.amountMinor !== null ? <Money minor={x.amountMinor} currency={r.currency} locale={locale} tone="auto" signed className="font-bold" /> : "?"}</td>
                        <td>{(x.state === "new" || x.state === "maybe_manual") && (
                          <select name={`cat_${x.index}`} aria-label={`Category for ${x.description || "row"}`} className="input !min-h-9 !py-1 !text-sm" defaultValue="">
                            <option value="">None yet</option>{cats.filter((c) => (x.amountMinor ?? 0) > 0 ? c.tier === "income" : c.tier !== "income").map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
                          </select>)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {r.parse.closingBalanceMinor !== null && (
              <section className="card mb-5">
                <label className="flex items-start gap-3"><input type="checkbox" name="updateBalance" value="1" className="mt-1 size-5 accent-[var(--color-violet)]" />
                  <span><span className="font-extrabold">Set this account&apos;s balance to match the statement</span>
                    <span className="block text-ink-soft">The statement ends on {r.parse.closingBalanceDate && formatDay(r.parse.closingBalanceDate, locale)} with a balance of <Money minor={r.parse.closingBalanceMinor} currency={r.currency} locale={locale} className="font-bold" />. Your account currently shows <Money minor={r.accountBalanceMinor} currency={r.currency} locale={locale} className="font-bold" />. Tick this only if the statement is the latest picture of the account.</span></span></label>
              </section>
            )}

            {r.fromPdf && (
              <section className="card mb-5"><label className="flex items-start gap-3"><input type="checkbox" name="checked" value="1" required className="mt-1 size-5 accent-[var(--color-violet)]" />
                <span><span className="font-extrabold">I compared these rows with my statement</span><span className="block text-ink-soft">Required for PDFs. You can undo the whole import afterwards.</span></span></label></section>
            )}
            <div className="flex flex-wrap gap-3">
              <button className="btn btn-primary" disabled={usable.length === 0 && true}>Save the ticked transactions</button>
              <button formAction={cancelImportAction} className="btn btn-secondary" formNoValidate>Cancel and discard</button>
            </div>
            {lowTrust && <p className="mt-3 text-sm text-ink-soft">You can still save, and you can undo the whole import afterwards.</p>}
          </form>
        </>
      )}
    </>
  );
}
