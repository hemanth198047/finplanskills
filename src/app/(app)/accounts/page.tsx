import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { listAccounts } from "@/server/accounts";
import { NOTICES, } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { EmptyState, Money, Notice, PageHeader, ProvenanceBadge } from "@/ui/bits";
import { SimulatedBadge } from "@/ui/simulated";
import { Icon } from "@/ui/icons";
import { relativeDays } from "@/ui/format";
import { daysBetween, todayIn } from "@/domain/dates";
import { KIND_LABEL, VISIBILITY_LABEL, LIABILITY_KINDS } from "@/domain/types";
import { archiveAccountAction } from "@/app/actions/accounts";

export const metadata: Metadata = { title: "Accounts" };
export const dynamic = "force-dynamic";

export default async function Accounts({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const notice = NOTICES[first(sp.notice) ?? ""];
  const { locale } = ctx.household;
  const all = listAccounts(ctx, { includeArchived: true });
  const active = all.filter((a) => !a.archived);
  const archived = all.filter((a) => a.archived && a.level === "owner");
  const today = todayIn(ctx.household.time_zone);
  const mine = active.filter((a) => a.level === "owner");
  const shared = active.filter((a) => a.level !== "owner" && !a.redacted);
  const totalsOnly = active.filter((a) => a.redacted);

  const Row = (a: (typeof active)[number]) => {
    const ago = a.balance_confirmed_at ? daysBetween(a.balance_confirmed_at.slice(0, 10), today) : null;
    return (
      <li key={a.id}>
        <Link href={`/accounts/${a.id}`} className="flex items-center justify-between gap-3 rounded-2xl p-3 no-underline hover:bg-paper">
          <span className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-lagoon-wash text-lagoon-deep"><Icon name={LIABILITY_KINDS.includes(a.kind) ? "alert" : "bank"} /></span>
            <span className="min-w-0">
              <span className="block truncate font-extrabold text-ink">{a.name}</span>
              <span className="block text-sm text-ink-soft">{KIND_LABEL[a.kind]} · {a.level === "owner" ? VISIBILITY_LABEL[a.visibility].title : `${a.owner_name}'s, you can ${a.level === "edit" ? "edit" : "view"}`} · {a.connection_id ? "from a connection" : `confirmed ${relativeDays(ago)}`}</span>
              {a.simulated ? <span className="mt-1 block"><SimulatedBadge /></span> : null}
            </span>
          </span>
          <Money minor={a.balance_minor} currency={a.currency} locale={locale} className="shrink-0 font-display text-xl font-bold" />
        </Link>
      </li>
    );
  };

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader title="Accounts" subtitle="Bank accounts, wallets and cards. You choose who sees each one."
        action={<span className="flex flex-wrap gap-2"><Link href="/connections" className="btn btn-secondary">Connections</Link><Link href="/import" className="btn btn-secondary">Import a statement</Link><Link href="/accounts/new" className="btn btn-primary"><Icon name="plus" size={20} />Add account</Link></span>} />
      {active.length === 0 ? (
        <EmptyState title="No accounts yet" icon="bank" action={<Link href="/accounts/new" className="btn btn-primary">Add your first account</Link>}>
          Start with the account you use most. You only need its name and today&apos;s balance.
        </EmptyState>
      ) : (
        <div className="space-y-5">
          {mine.length > 0 && <section className="card" aria-labelledby="mine"><h2 id="mine" className="mb-1 text-2xl font-bold">Yours</h2><ul>{mine.map(Row)}</ul></section>}
          {shared.length > 0 && <section className="card" aria-labelledby="shared"><h2 id="shared" className="mb-1 text-2xl font-bold">Shared with you</h2><ul>{shared.map(Row)}</ul></section>}
          {totalsOnly.length > 0 && (
            <section className="card" aria-labelledby="tot">
              <h2 id="tot" className="mb-1 text-2xl font-bold">Shared as totals only</h2>
              <p className="text-ink-soft">{totalsOnly.length} account{totalsOnly.length > 1 ? "s are" : " is"} included in household totals. The owner has chosen not to share names or transactions.</p>
            </section>
          )}
        </div>
      )}
      <p className="mt-5 flex flex-wrap items-center gap-2 text-sm text-ink-soft"><ProvenanceBadge kind="user_entered" /> Accounts are tracked by hand, from statement files you upload, or from a connection you set up. Real bank connections are not available yet. Only a practice connection with made-up data is.</p>
      {archived.length > 0 && (
        <section className="card mt-5" aria-labelledby="arch">
          <h2 id="arch" className="mb-2 text-xl font-bold">Archived</h2>
          <ul className="divide-y divide-line">
            {archived.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                <span className="font-bold">{a.name}</span>
                <form action={archiveAccountAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="archive" value="0" /><button className="btn btn-secondary btn-small">Restore</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
