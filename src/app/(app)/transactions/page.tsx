import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { listAccounts } from "@/server/accounts";
import { listCategories, listTransactions } from "@/server/transactions";
import { listMembers } from "@/server/households";
import { resolvePeriod, first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { EmptyState, Money, Notice, PageHeader } from "@/ui/bits";
import { Icon } from "@/ui/icons";
import { PeriodNav } from "@/ui/period-nav";
import { formatDay } from "@/ui/format";
import { atLeast } from "@/domain/visibility";
import { summarizeFlow } from "@/domain/cashflow";

export const metadata: Metadata = { title: "Activity" };
export const dynamic = "force-dynamic";

export default async function Activity({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const { kind, period, prev, next } = resolvePeriod(sp, ctx.household.time_zone);
  const q = first(sp.q)?.slice(0, 80) ?? "", acct = first(sp.acct) ?? "", cat = first(sp.cat) ?? "", who = first(sp.who) ?? "";
  const { locale, currency } = ctx.household;
  const txs = listTransactions(ctx, { start: period.start, end: period.end, q: q || undefined, accountId: acct || undefined, categoryId: cat || undefined, memberId: who || undefined, limit: 400 });
  const accounts = listAccounts(ctx).filter((a) => atLeast(a.level, "details"));
  const cats = listCategories(ctx), members = listMembers(ctx);
  const notice = NOTICES[first(sp.notice) ?? ""];
  const flow = summarizeFlow(txs.filter((t) => t.currency === currency));
  const groups = new Map<string, typeof txs>();
  for (const t of txs) groups.set(t.date, [...(groups.get(t.date) ?? []), t]);
  const filtering = Boolean(q || acct || cat || who);
  const extra = `${q ? `&q=${encodeURIComponent(q)}` : ""}${acct ? `&acct=${acct}` : ""}${cat ? `&cat=${cat}` : ""}${who ? `&who=${who}` : ""}`;

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader title="Activity" subtitle="Everything you can see, newest first." action={<span className="flex flex-wrap gap-2"><Link href="/transfers" className="btn btn-secondary">Link transfers</Link><Link href="/transactions/new" className="btn btn-primary"><Icon name="plus" size={20} />Add</Link></span>} />
      <PeriodNav base="/transactions" kind={kind} period={period} prev={prev} next={next} locale={locale} extra={extra} />

      <form className="card mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" role="search" aria-label="Filter transactions">
        <input type="hidden" name="p" value={kind} /><input type="hidden" name="d" value={period.start} />
        <div className="lg:col-span-2"><label className="label" htmlFor="q">Search</label><input id="q" name="q" defaultValue={q} placeholder="Description or note" className="input" /></div>
        <div><label className="label" htmlFor="acct">Account</label><select id="acct" name="acct" defaultValue={acct} className="input"><option value="">All</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <div><label className="label" htmlFor="cat">Category</label><select id="cat" name="cat" defaultValue={cat} className="input"><option value="">All</option><option value="none">No category yet</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select></div>
        <div><label className="label" htmlFor="who">Paid by</label><select id="who" name="who" defaultValue={who} className="input"><option value="">Anyone</option>{members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}</select></div>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-5"><button className="btn btn-secondary btn-small">Apply filters</button>{filtering && <Link href={`/transactions?p=${kind}&d=${period.start}`} className="btn btn-quiet btn-small">Clear</Link>}</div>
      </form>

      {txs.length === 0 ? (
        <EmptyState title={filtering ? "Nothing matches those filters" : "No activity in this period"} icon="list" action={<Link href="/transactions/new" className="btn btn-primary">Add a transaction</Link>}>
          {filtering ? "Try clearing a filter or choosing a longer period." : "Cash purchases and anything your accounts do not show only appear here when you add them."}
        </EmptyState>
      ) : (
        <>
          <p className="mb-3 text-ink-soft" aria-live="polite">{txs.length} entr{txs.length === 1 ? "y" : "ies"} · in <Money minor={flow.in_minor} currency={currency} locale={locale} className="font-bold money-in" /> · out <Money minor={flow.out_minor} currency={currency} locale={locale} className="font-bold money-out" /> <span className="text-sm">(transfers excluded)</span></p>
          <div className="space-y-4">
            {[...groups.entries()].map(([date, rows]) => (
              <section key={date} className="card !p-3 sm:!p-4" aria-label={formatDay(date, locale)}>
                <h2 className="px-2 pb-1 text-base font-extrabold text-ink-soft">{formatDay(date, locale, { weekday: "long", day: "numeric", month: "long" })}</h2>
                <ul>{rows.map((t) => (
                  <li key={t.id}><Link href={`/transactions/${t.id}`} className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2.5 no-underline hover:bg-paper">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-paper text-xl" aria-hidden="true">{t.kind === "transfer" ? "🔁" : t.category_emoji ?? "❔"}</span>
                      <span className="min-w-0"><span className="block truncate font-extrabold text-ink">{t.description}</span>
                        <span className="block truncate text-sm text-ink-soft">{t.account_name}{t.category_name ? ` · ${t.category_name}` : t.kind === "transfer" ? " · transfer, not spending" : " · no category yet"}{t.payer_name ? ` · ${t.payer_name}` : ""}{t.scope === "shared" ? " · shared" : ""}</span></span></span>
                    <Money minor={t.amount_minor} currency={t.currency} locale={locale} tone={t.kind === "transfer" ? undefined : "auto"} signed className="shrink-0 font-display text-lg font-bold" /></Link></li>
                ))}</ul>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
