import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getConnection } from "@/server/connections";
import { NotFoundError } from "@/server/accounts";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { Money, Notice, PageHeader } from "@/ui/bits";
import { SimulatedBadge } from "@/ui/simulated";
import { syncAction, stopAction } from "@/app/actions/connections";

export const metadata: Metadata = { title: "Connection" };
export const dynamic = "force-dynamic";

const when = (iso: string, tz: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(new Date(iso));

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const sp = await searchParams;
  let c; try { c = getConnection(ctx, id); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  const n = NOTICES[first(sp.notice) ?? ""];
  const tz = ctx.household.time_zone, { locale } = ctx.household;
  const active = c.status === "active";
  return (
    <>
      {n && <Notice tone={n.tone}>{n.text}</Notice>}
      <PageHeader back={{ href: "/connections", label: "Connections" }} title={c.institution_name}
        subtitle={<span className="flex flex-wrap items-center gap-2">{c.status === "active" ? "Sharing is on" : c.status === "expired" ? "The agreement has ended" : "Sharing was stopped"}{c.simulated ? <SimulatedBadge /> : null}</span>} />

      {c.last_error && active && <div className="mb-4"><Notice tone="warn">The last refresh failed: {c.last_error} Your earlier data is unchanged.</Notice></div>}

      <section className="card mb-5" aria-labelledby="fresh">
        <h2 id="fresh" className="mb-2 text-2xl font-bold">Freshness</h2>
        <p className="text-ink-soft">{c.last_synced_at ? <>Last refreshed <strong className="text-ink">{when(c.last_synced_at, tz)}</strong>.</> : "Not refreshed yet."} Sharing {active ? <>ends on <strong className="text-ink">{when(c.expires_at, tz)}</strong></> : "is off"}.</p>
        {active && <form action={syncAction} className="mt-3"><input type="hidden" name="id" value={c.id} /><button className="btn btn-primary">Refresh now</button></form>}
      </section>

      <section className="card mb-5" aria-labelledby="accts">
        <h2 id="accts" className="mb-2 text-2xl font-bold">Accounts from this connection</h2>
        <div className="overflow-x-auto"><table className="data">
          <caption className="sr-only">Accounts and balance check</caption>
          <thead><tr><th scope="col">Account</th><th scope="col" className="text-right">Bank says</th><th scope="col" className="text-right">This app shows</th></tr></thead>
          <tbody>{c.accounts.map((a, i) => (
            <tr key={i}>
              <td>{a.account_id ? <Link href={`/accounts/${a.account_id}`} className="font-bold">{a.provider_name}</Link> : <span>{a.provider_name} <span className="text-sm text-ink-soft">(deleted)</span></span>}</td>
              <td className="text-right">{a.provider_balance_minor !== null && a.currency ? <Money minor={a.provider_balance_minor} currency={a.currency} locale={locale} /> : "Not provided"}{a.provider_balance_as_of && <span className="block text-xs text-ink-soft">as of {a.provider_balance_as_of}</span>}</td>
              <td className="text-right">{a.local_balance !== null && a.currency ? <Money minor={a.local_balance} currency={a.currency} locale={locale} /> : "n/a"}{a.local_balance !== null && a.provider_balance_minor !== null && a.local_balance !== a.provider_balance_minor && <span className="block text-xs font-bold text-[#7a4d00]">Differs, maybe because of entries you added</span>}</td>
            </tr>))}</tbody>
        </table></div>
      </section>

      <section className="card mb-5" aria-labelledby="hist">
        <h2 id="hist" className="mb-2 text-2xl font-bold">Refresh history</h2>
        {c.runs.length === 0 ? <p className="text-ink-soft">Nothing yet.</p> : (
          <ul className="divide-y divide-line">{c.runs.map((r, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-2"><span>{when(r.started_at, tz)}</span><span className="text-ink-soft">{r.status === "ok" ? `${r.added} new, ${r.updated} updated${r.removed ? `, ${r.removed} removed` : ""}` : "Failed"}</span></li>))}</ul>
        )}
      </section>

      <section className="card mb-5" aria-labelledby="agreed">
        <h2 id="agreed" className="mb-2 text-2xl font-bold">What you agreed to</h2>
        <p className="mb-2 text-sm text-ink-soft">On {when(c.consent.granted_at, tz)}{c.consent.revoked_at ? `. Stopped on ${when(c.consent.revoked_at, tz)}` : ""}.</p>
        <p className="whitespace-pre-line text-ink-soft">{c.consent.statement_text}</p>
      </section>

      {c.status !== "revoked" && (
        <section className="card" aria-labelledby="stop">
          <h2 id="stop" className="mb-2 text-2xl font-bold">Stop sharing</h2>
          <p className="mb-3 text-ink-soft">The access key is erased right away and nothing more is fetched. Choose what happens to what was already imported.</p>
          <div className="flex flex-wrap gap-3">
            <form action={stopAction}><input type="hidden" name="id" value={c.id} /><button className="btn btn-secondary">Stop and keep the data</button></form>
            <form action={stopAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="deleteData" value="1" /><button className="btn btn-danger">Stop and delete imported data</button></form>
          </div>
          <p className="mt-3 text-sm text-ink-soft">Deleting removes imported transactions. Accounts that have nothing else in them are removed too. Entries you typed yourself are kept.</p>
        </section>
      )}
    </>
  );
}
