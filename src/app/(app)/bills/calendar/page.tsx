import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { occurrences } from "@/server/bills";
import { daysInMonth, parseISO, toISO, todayIn, weekday, addDays } from "@/domain/dates";
import { first, type SP } from "@/server/period";
import { Money, PageHeader } from "@/ui/bits";
import { StatusPill } from "@/ui/bill-bits";
import { formatDay } from "@/ui/format";
import { Icon } from "@/ui/icons";

export const metadata: Metadata = { title: "Bills calendar" };
export const dynamic = "force-dynamic";

const shiftMonth = (y: number, m: number, d: number) => { const t = y * 12 + (m - 1) + d; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const today = todayIn(ctx.household.time_zone);
  const raw = first((await searchParams).month);
  const base = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw ?? "") ? raw! : today.slice(0, 7);
  const [y, m] = base.split("-").map(Number);
  const start = toISO(y, m, 1), end = toISO(y, m, daysInMonth(y, m));
  const occ = occurrences(ctx, start, end, today);
  const by = new Map<string, typeof occ>();
  for (const o of occ) by.set(o.dueDate, [...(by.get(o.dueDate) ?? []), o]);
  const lead = (weekday(start) + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth(y, m) }, (_, i) => toISO(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  const prev = shiftMonth(y, m, -1), next = shiftMonth(y, m, 1);
  const q = (t: { y: number; m: number }) => `/bills/calendar?month=${t.y}-${String(t.m).padStart(2, "0")}`;
  const { locale } = ctx.household;
  const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
  const total = occ.filter((o) => !o.settled && o.bill.currency === ctx.household.currency).reduce((s, o) => s + o.amountMinor, 0);
  return (
    <>
      <PageHeader back={{ href: "/bills", label: "Bills" }} title="Calendar" subtitle="Every due date in the month. Add them to your phone calendar for alerts."
        action={<a href="/bills/calendar.ics" className="btn btn-secondary">Add to my calendar</a>} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link href={q(prev)} className="btn btn-secondary btn-small" aria-label="Previous month"><Icon name="arrowL" size={18} /></Link>
        <h2 className="text-2xl font-bold">{title}</h2>
        <Link href={q(next)} className="btn btn-secondary btn-small" aria-label="Next month"><Icon name="arrowR" size={18} /></Link>
      </div>

      <div className="card mb-5 !p-2 sm:!p-4" aria-hidden="true">
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-extrabold text-ink-soft sm:text-sm">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-1">{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((c, i) => {
            const list = c ? by.get(c) ?? [] : [];
            return (
              <div key={i} className={`min-h-16 rounded-xl p-1 text-left sm:min-h-24 sm:p-2 ${c ? "bg-paper" : ""} ${c === today ? "ring-2 ring-violet" : ""}`}>
                {c && <span className="text-xs font-extrabold sm:text-sm">{Number(c.slice(8))}</span>}
                {list.slice(0, 2).map((o, k) => <span key={k} className={`mt-0.5 block truncate rounded-md px-1 text-[10px] font-bold leading-4 sm:text-xs ${o.status === "overdue" ? "bg-coral-wash text-coral-deep" : o.settled ? "bg-lagoon-wash text-lagoon-deep" : "bg-violet-wash text-[#3d24b8]"}`}>{o.bill.name}</span>)}
                {list.length > 2 && <span className="block text-[10px] font-bold text-ink-soft sm:text-xs">+{list.length - 2} more</span>}
              </div>
            );
          })}
        </div>
      </div>

      <section className="card" aria-labelledby="list">
        <h2 id="list" className="mb-1 text-2xl font-bold">{title} in a list</h2>
        {occ.length === 0 ? <p className="text-ink-soft">Nothing is due this month.</p> : (
          <>
            <ul>{occ.map((o) => (
              <li key={`${o.bill.id}|${o.dueDate}`}><Link href={o.settled ? `/bills/${o.bill.id}` : `/bills/${o.bill.id}/pay?due=${o.dueDate}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3 no-underline hover:bg-paper">
                <span><span className="block font-extrabold text-ink">{o.bill.name}</span><span className="text-sm text-ink-soft">{formatDay(o.dueDate, locale, { weekday: "short", day: "numeric", month: "short" })}</span></span>
                <span className="flex items-center gap-3"><Money minor={o.amountMinor} currency={o.bill.currency} locale={locale} className="font-bold" /><StatusPill status={o.status} income={o.bill.direction === "in"} /></span>
              </Link></li>))}</ul>
            <p className="mt-2 text-sm text-ink-soft">Still to pay this month: <Money minor={total} currency={ctx.household.currency} locale={locale} className="font-bold" />{occ.some((o) => !o.settled && o.estimate) ? ", including estimates" : ""}.</p>
          </>
        )}
      </section>
    </>
  );
}
