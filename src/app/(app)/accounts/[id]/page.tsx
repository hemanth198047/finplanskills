import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getAccount, listGrants, NotFoundError } from "@/server/accounts";
import { listTransactions } from "@/server/transactions";
import { recentImports } from "@/server/imports";
import { undoImportAction } from "@/app/actions/imports";
import { listMembers } from "@/server/households";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { Money, Notice, PageHeader, ProvenanceBadge } from "@/ui/bits";
import { SimulatedBadge } from "@/ui/simulated";
import { daysBetween, todayIn } from "@/domain/dates";
import { relativeDays, formatDay } from "@/ui/format";
import { KIND_LABEL, VISIBILITY_LABEL } from "@/domain/types";
import { atLeast } from "@/domain/visibility";
import { BalanceForm, SharingForm, DangerZone } from "./forms";
import { archiveAccountAction, renameAccountAction } from "@/app/actions/accounts";

export const metadata: Metadata = { title: "Account" };
export const dynamic = "force-dynamic";

export default async function AccountPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const sp = await searchParams;
  let a;
  try { a = getAccount(ctx, id, "totals"); } catch (e) { if (e instanceof NotFoundError) notFound(); throw e; }
  const notice = NOTICES[first(sp.notice) ?? ""];
  const { locale } = ctx.household;
  const isOwner = a.level === "owner";
  const canEdit = atLeast(a.level, "edit");
  const ago = a.balance_confirmed_at ? daysBetween(a.balance_confirmed_at.slice(0, 10), todayIn(ctx.household.time_zone)) : null;
  const txs = atLeast(a.level, "details") ? listTransactions(ctx, { accountId: a.id, limit: 30 }) : [];
  const members = listMembers(ctx).filter((m) => m.id !== a.owner_member_id);
  const grants = isOwner ? listGrants(ctx, a.id) : [];

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader back={{ href: "/accounts", label: "Accounts" }} title={a.name}
        subtitle={<>{KIND_LABEL[a.kind]} · {a.currency}{a.archived ? " · archived" : ""}{!isOwner && a.owner_name ? ` · ${a.owner_name}'s account` : ""}</>} />

      <section className="sunrise mb-5" aria-labelledby="bal">
        <h2 id="bal" className="text-lg font-bold text-white/85">{a.kind === "card" || a.kind === "loan" ? "You owe" : "Balance"}</h2>
        <p className="font-display text-5xl font-extrabold text-sun tnum"><Money minor={a.kind === "card" || a.kind === "loan" ? Math.abs(a.balance_minor) : a.balance_minor} currency={a.currency} locale={locale} /></p>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-white/85">{a.connection_id || a.source === "imported" && a.simulated ? <><ProvenanceBadge kind="imported" label="From a connection" /> as reported at the last refresh</> : <><ProvenanceBadge kind="user_entered" /> confirmed by a person {relativeDays(ago)}</>}{a.simulated ? <SimulatedBadge /> : null}</p>
      </section>

      {canEdit && <section className="card mb-5" aria-labelledby="upd"><h2 id="upd" className="mb-1 text-2xl font-bold">Does this balance match reality?</h2>
        <p className="mb-3 text-ink-soft">Check your bank app or wallet. If it differs, type the real balance and we will correct it without touching your transactions.</p>
        <BalanceForm id={a.id} /></section>}

      {isOwner && (
        <section className="card mb-5" aria-labelledby="share">
          <h2 id="share" className="mb-1 text-2xl font-bold">Who can see this</h2>
          <p className="mb-3 text-ink-soft">Currently: <strong>{VISIBILITY_LABEL[a.visibility].title}</strong>. Connecting or creating an account never shares it on its own. Being the household owner does not let anyone see a private account.</p>
          <SharingForm id={a.id} visibility={a.visibility} members={members.map((m) => ({ id: m.id, name: m.display_name, role: m.role }))} grants={grants} />
        </section>
      )}

      {atLeast(a.level, "details") ? (
        <section className="card mb-5" aria-labelledby="tx">
          <div className="mb-2 flex items-center justify-between gap-3"><h2 id="tx" className="text-2xl font-bold">Recent transactions</h2>
            {canEdit && <span className="flex gap-2"><Link href={`/import?account=${a.id}`} className="btn btn-secondary btn-small">Import statement</Link><Link href={`/transactions/new?account=${a.id}`} className="btn btn-secondary btn-small">Add one</Link></span>}</div>
          {txs.length === 0 ? <p className="text-ink-soft">Nothing recorded for this account yet.</p> : (
            <ul className="divide-y divide-line">{txs.map((t) => (
              <li key={t.id}><Link href={`/transactions/${t.id}`} className="flex items-center justify-between gap-3 py-2.5 no-underline hover:bg-paper">
                <span className="min-w-0"><span className="block truncate font-bold text-ink">{t.description}</span><span className="block text-sm text-ink-soft">{formatDay(t.date, locale)}{t.category_name ? ` · ${t.category_name}` : ""}</span></span>
                <Money minor={t.amount_minor} currency={t.currency} locale={locale} tone={t.kind === "transfer" ? undefined : "auto"} signed className="shrink-0 font-extrabold" /></Link></li>))}</ul>
          )}
        </section>
      ) : <Notice tone="info">The owner shares this account&apos;s balance in household totals only, so transactions are not shown to you.</Notice>}

      {canEdit && recentImports(ctx, a.id).length > 0 && (
        <section className="card mb-5" aria-labelledby="imps"><h2 id="imps" className="mb-2 text-2xl font-bold">Recent imports</h2>
          <ul className="divide-y divide-line">{recentImports(ctx, a.id).map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-bold">{i.filename}</span> <span className="text-sm text-ink-soft">{i.status === "undone" ? "undone" : `${i.imported_count} added`}</span></span>
              {i.status === "committed" && <form action={undoImportAction}><input type="hidden" name="id" value={i.id} /><button className="btn btn-quiet btn-small">Undo</button></form>}</li>))}</ul></section>
      )}

      {isOwner && (
        <section className="card" aria-labelledby="manage">
          <h2 id="manage" className="mb-3 text-2xl font-bold">Manage</h2>
          <form action={renameAccountAction} className="mb-4 flex flex-wrap items-end gap-3"><input type="hidden" name="id" value={a.id} />
            <div className="min-w-56 flex-1"><label className="label" htmlFor="rn">Rename</label><input id="rn" name="name" defaultValue={a.name} maxLength={80} className="input" /></div>
            <button className="btn btn-secondary">Save name</button></form>
          <div className="flex flex-wrap gap-3">
            <form action={archiveAccountAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="archive" value={a.archived ? "0" : "1"} /><button className="btn btn-secondary">{a.archived ? "Restore this account" : "Archive (hide, keep history)"}</button></form>
          </div>
          <DangerZone id={a.id} />
        </section>
      )}
    </>
  );
}
