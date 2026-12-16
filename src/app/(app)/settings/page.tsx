import Link from "next/link";
import type { Metadata } from "next";
import { requireCtx } from "@/server/context";
import { activityLog, DataError } from "@/server/data";
import { Notice, PageHeader } from "@/ui/bits";
import { getLang } from "@/server/lang";
import { LANGS, t } from "@/i18n";
import { setLangAction } from "@/app/actions/lang";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { DeleteAccountForm, DeleteHouseholdForm } from "./danger-forms";

export const metadata: Metadata = { title: "Your data" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const lang = await getLang();
  const notice = NOTICES[first((await searchParams).notice) ?? ""];
  let log: ReturnType<typeof activityLog> | null = null;
  try { log = activityLog(ctx, 50); } catch (e) { if (!(e instanceof DataError)) throw e; }
  const owner = ctx.role === "owner";
  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader title="Your data" subtitle="Take a copy, see what has happened, or delete everything. It is yours." />
      <section className="card mb-5" aria-labelledby="lg"><h2 id="lg" className="mb-1 text-xl font-bold">{t(lang, "lang.title")}</h2>
        <p className="mb-3 text-ink-soft">{t(lang, "lang.help")}</p>
        <form action={setLangAction} className="flex flex-wrap items-center gap-3">
          <label htmlFor="lang" className="sr-only">{t(lang, "lang.title")}</label>
          <select id="lang" name="lang" className="input !w-auto" defaultValue={lang}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select>
          <button className="btn btn-secondary">{t(lang, "lang.save")}</button>
        </form></section>
      <section className="card mb-5" aria-labelledby="rs"><h2 id="rs" className="mb-1 text-xl font-bold">Restore a backup</h2>
        <p className="mb-3 text-ink-soft">Rebuild an empty household from a file you downloaded here.</p>
        <Link href="/restore" className="btn btn-secondary">Restore from a file</Link></section>
      <section className="card" aria-labelledby="dl"><h2 id="dl" className="mb-2 text-xl font-bold">Download a copy</h2>
        <p className="mb-3 text-ink-soft">Contains what you can see: your accounts, transactions, bills, budgets, goals, loans and review notes. Accounts shared with you as totals only, and anything private to someone else, are left out. Passwords and access keys are never included.</p>
        <div className="flex flex-wrap gap-3"><a href="/settings/export.json" className="btn btn-primary" download>Everything (JSON)</a><a href="/settings/transactions.csv" className="btn btn-secondary" download>Transactions (CSV, opens in Excel)</a></div>
        <p className="mt-3 text-sm text-ink-soft">The JSON file is a complete backup of your view. There is no one-click restore yet.</p>
      </section>
      <section className="card mt-5" aria-labelledby="dev"><h2 id="dev" className="mb-1 text-xl font-bold">Phone app</h2><p className="text-ink-soft">See the phones signed in to your account and sign any of them out.</p><p className="mt-2"><a className="btn btn-secondary btn-small" href="/devices">Manage phones</a></p></section>
      {log && (
        <section className="card mt-5" aria-labelledby="log"><h2 id="log" className="mb-1 text-xl font-bold">Activity log</h2>
          <p className="mb-2 text-sm text-ink-soft">Important events in this household, newest first. It records what happened and when, never amounts or details.</p>
          <ul className="divide-y divide-line">{log.map((e, i) => <li key={i} className="flex flex-wrap justify-between gap-2 py-2"><span>{e.text}{e.mine ? <span className="text-ink-soft"> (you)</span> : null}</span><span className="text-sm text-ink-soft">{e.at.slice(0, 16).replace("T", " ")} UTC</span></li>)}</ul></section>
      )}
      <section className="card mt-5 border-coral" aria-labelledby="del"><h2 id="del" className="mb-2 text-xl font-bold text-coral-deep">Delete</h2>
        {owner && (<div className="mb-6"><h3 className="font-extrabold">Delete the whole household</h3>
          <p className="mb-3 text-ink-soft">Removes {ctx.household.name} for everyone: every account, transaction, bill, goal, loan, comment and connection. This cannot be undone. Download a copy first if you want one.</p>
          <DeleteHouseholdForm householdName={ctx.household.name} /></div>)}
        <h3 className="font-extrabold">Delete my account</h3>
        <p className="mb-3 text-ink-soft">{owner ? "If you are the only person in the household, this deletes it too. If others share it, delete the household above instead." : "Removes your sign-in, and the accounts, bills, goals and loans you added, along with their entries. The rest of the household keeps its own data."} This cannot be undone.</p>
        <DeleteAccountForm />
      </section>
    </>
  );
}
