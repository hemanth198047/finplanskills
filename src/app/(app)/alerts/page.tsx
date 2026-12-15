import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { alertsFor, getAlertSettings } from "@/server/alerts";
import { currencyExponent, minorToMajor } from "@/domain/money";
import { EmptyState, PageHeader } from "@/ui/bits";
import { Icon } from "@/ui/icons";
import { AlertForm } from "./alert-form";

export const metadata: Metadata = { title: "Alerts" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await requireCtx();
  const list = alertsFor(ctx), st = getAlertSettings(ctx), cur = ctx.household.currency;
  const f = (n: number | null) => (n === null ? "" : minorToMajor(n, cur).toFixed(currencyExponent(cur)));
  return (
    <>
      <PageHeader title="Alerts" subtitle="Things that need a moment's attention, from what you can see." />
      {list.length === 0 ? <EmptyState title="All quiet" icon="check">Nothing needs attention right now.</EmptyState> : (
        <ul className="space-y-3">{list.map((a) => (
          <li key={a.key}><Link href={a.href} className="card flex items-start gap-3 no-underline hover:border-violet">
            <span className={a.level === "attention" ? "text-coral-deep" : "text-ink-soft"}><Icon name={a.level === "attention" ? "alert" : "bell"} /></span>
            <span className="min-w-0"><span className="block font-extrabold text-ink">{a.title}</span><span className="block text-ink-soft">{a.detail}</span><span className="text-sm font-bold text-ink-soft">{a.level === "attention" ? "Needs attention" : "Heads up"}</span></span>
          </Link></li>))}</ul>
      )}
      <section className="card mt-6" aria-labelledby="set"><h2 id="set" className="mb-1 text-xl font-bold">Your alert settings</h2>
        <p className="mb-3 text-sm text-ink-soft">Alerts show up inside Hearth when you open it. We do not send emails or phone notifications yet. Settings are yours alone.</p>
        <AlertForm currency={cur} low={f(st.lowBalanceMinor)} large={f(st.largeSpendMinor)} /></section>
    </>
  );
}
