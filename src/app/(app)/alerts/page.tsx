import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { alertsFor, getAlertSettings } from "@/server/alerts";
import { currencyExponent, minorToMajor } from "@/domain/money";
import { EmptyState, PageHeader } from "@/ui/bits";
import { Icon } from "@/ui/icons";
import { AlertForm } from "./alert-form";
import { getEmailPrefs } from "@/server/email";
import { emailConfigured } from "@/server/mailer";
import { requestEmailAction, turnOffEmailAction } from "@/app/actions/email";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { Notice } from "@/ui/bits";

export const metadata: Metadata = { title: "Alerts" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(), sp = await searchParams;
  const notice = NOTICES[first(sp.notice) ?? ""], emailError = first(sp.emailError), prefs = getEmailPrefs(ctx), emailOn = emailConfigured();
  const list = alertsFor(ctx), st = getAlertSettings(ctx), cur = ctx.household.currency;
  const f = (n: number | null) => (n === null ? "" : minorToMajor(n, cur).toFixed(currencyExponent(cur)));
  return (
    <>
      <PageHeader title="Alerts" subtitle="Things that need a moment's attention, from what you can see." />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {emailError && <Notice tone="error">{emailError.slice(0, 300)}</Notice>}
      {list.length === 0 ? <EmptyState title="All quiet" icon="check">Nothing needs attention right now.</EmptyState> : (
        <ul className="space-y-3">{list.map((a) => (
          <li key={a.key}><Link href={a.href} className="card flex items-start gap-3 no-underline hover:border-violet">
            <span className={a.level === "attention" ? "text-coral-deep" : "text-ink-soft"}><Icon name={a.level === "attention" ? "alert" : "bell"} /></span>
            <span className="min-w-0"><span className="block font-extrabold text-ink">{a.title}</span><span className="block text-ink-soft">{a.detail}</span><span className="text-sm font-bold text-ink-soft">{a.level === "attention" ? "Needs attention" : "Heads up"}</span></span>
          </Link></li>))}</ul>
      )}
      <section className="card mt-6" aria-labelledby="set"><h2 id="set" className="mb-1 text-xl font-bold">Your alert settings</h2>
        <p className="mb-3 text-sm text-ink-soft">Alerts show up inside Hearth when you open it. Phone notifications are not available. Settings are yours alone.</p>
        <AlertForm currency={cur} low={f(st.lowBalanceMinor)} large={f(st.largeSpendMinor)} /></section>
      <section className="card mt-6" aria-labelledby="em"><h2 id="em" className="mb-1 text-xl font-bold">Email reminders</h2>
        {!emailOn ? <p className="text-ink-soft">Email is not set up on this server, so Hearth cannot send reminders. Whoever runs this Hearth can turn it on (see the README). Alerts still appear here.</p> : prefs.status === "off" ? (
          <form action={requestEmailAction} className="space-y-3">
            <p className="text-ink-soft">Get one email when something needs a look, sent to {ctx.email}. You will get a link to confirm first. You never get the same email again within a week, and each email has a stop link.</p>
            <fieldset><legend className="mb-1 font-bold">What should the emails say?</legend>
              <label className="mb-2 flex items-start gap-2"><input type="radio" name="detail" value="summary" defaultChecked className="mt-1" /><span><strong>Only a count</strong> (recommended). It says how many things need a look, and nothing about accounts or amounts, because email is not a private channel.</span></label>
              <label className="flex items-start gap-2"><input type="radio" name="detail" value="details" className="mt-1" /><span><strong>The details</strong>. It lists each alert, including bill names, account names and amounts.</span></label></fieldset>
            <button className="btn btn-secondary">Send me a confirmation link</button>
          </form>
        ) : (
          <div className="space-y-3">
            <p className="text-ink-soft">{prefs.status === "pending" ? `Waiting for you to confirm. We sent a link to ${prefs.address}. Reminders start after you open it and press Confirm.` : `On, sent to ${prefs.address}. ${prefs.detail === "summary" ? "The emails only give a count." : "The emails list each alert."}`}</p>
            <form action={turnOffEmailAction}><button className="btn btn-quiet">{prefs.status === "pending" ? "Cancel" : "Turn off reminder emails"}</button></form>
          </div>
        )}
      </section>
    </>
  );
}
