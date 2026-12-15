import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { listConnections } from "@/server/connections";
import { availableProviders, unavailableProviders } from "@/integrations/registry";
import { vaultReady } from "@/integrations/vault";
import { EmptyState, Notice, PageHeader } from "@/ui/bits";
import { SimulatedBadge } from "@/ui/simulated";
import { Icon } from "@/ui/icons";
import { relativeDays } from "@/ui/format";

export const metadata: Metadata = { title: "Connections" };
export const dynamic = "force-dynamic";

const STATUS = { active: "Sharing", expired: "Agreement ended", revoked: "Stopped" } as const;

export default async function Page() {
  const ctx = await requireCtx();
  const conns = listConnections(ctx);
  const ready = vaultReady();
  return (
    <>
      <PageHeader title="Connections" subtitle="Let a bank share your accounts and transactions automatically. Read only, and you can stop at any time." />
      {!ready && <div className="mb-5"><Notice tone="warn">Connections are switched off on this server until an encryption key is set (<code>TOKEN_ENCRYPTION_KEY</code>). Everything else still works.</Notice></div>}

      <section className="mb-6" aria-labelledby="yours">
        <h2 id="yours" className="mb-3 text-2xl font-bold">Your connections</h2>
        {conns.length === 0 ? (
          <EmptyState title="Nothing connected yet" icon="link">You can try a practice connection with made-up data, or upload a statement file you downloaded from your bank.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {conns.map((c) => (
              <li key={c.id}>
                <Link href={`/connections/${c.id}`} className="card flex flex-wrap items-center justify-between gap-3 no-underline hover:border-violet">
                  <span>
                    <span className="block text-lg font-extrabold">{c.institution_name}</span>
                    <span className="block text-sm text-ink-soft">{STATUS[c.status]}{c.last_synced_at ? ` · refreshed ${relativeDays(Math.max(0, Math.floor((Date.now() - new Date(c.last_synced_at).getTime()) / 86400000)))}` : ""}{c.last_error ? " · last refresh failed" : ""}</span>
                  </span>
                  {c.simulated ? <SimulatedBadge /> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add">
        <h2 id="add" className="mb-3 text-2xl font-bold">Add a connection</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {availableProviders().map((p) => (
            <div key={p.id} className="card">
              <h3 className="flex flex-wrap items-center gap-2 text-xl font-extrabold">{p.label} {p.simulated && <SimulatedBadge />}</h3>
              <p className="my-2 text-ink-soft">{p.simulated ? "A practice bank with made-up accounts and transactions. Use it to see how connecting, syncing and stopping work. No real bank is contacted." : ""}</p>
              {ready ? <Link href={`/connections/new?provider=${p.id}`} className="btn btn-primary">Try it</Link> : <button disabled className="btn btn-primary">Needs server setup</button>}
            </div>
          ))}
          {unavailableProviders.map((p) => (
            <div key={p.id} className="card opacity-80">
              <h3 className="flex items-center gap-2 text-xl font-extrabold"><Icon name="lock" size={18} />{p.label}</h3>
              <p className="my-2 text-ink-soft">{p.reason}</p>
              <Link href="/import" className="btn btn-secondary">Upload a statement instead</Link>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
