import type { Metadata } from "next";
import { requireCtx } from "@/server/context";
import { activityLog, DataError } from "@/server/data";
import { PageHeader } from "@/ui/bits";
import { DeleteAccountForm, DeleteHouseholdForm } from "./danger-forms";

export const metadata: Metadata = { title: "Your data" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await requireCtx();
  let log: ReturnType<typeof activityLog> | null = null;
  try { log = activityLog(ctx, 50); } catch (e) { if (!(e instanceof DataError)) throw e; }
  const owner = ctx.role === "owner";
  return (
    <>
      <PageHeader title="Your data" subtitle="Take a copy, see what has happened, or delete everything. It is yours." />
      <section className="card" aria-labelledby="dl"><h2 id="dl" className="mb-2 text-xl font-bold">Download a copy</h2>
        <p className="mb-3 text-ink-soft">Contains what you can see: your accounts, transactions, bills, budgets, goals, loans and review notes. Accounts shared with you as totals only, and anything private to someone else, are left out. Passwords and access keys are never included.</p>
        <div className="flex flex-wrap gap-3"><a href="/settings/export.json" className="btn btn-primary" download>Everything (JSON)</a><a href="/settings/transactions.csv" className="btn btn-secondary" download>Transactions (CSV, opens in Excel)</a></div>
        <p className="mt-3 text-sm text-ink-soft">The JSON file is a complete backup of your view. There is no one-click restore yet.</p>
      </section>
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
