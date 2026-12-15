"use client";
import { useState, useTransition } from "react";
import { previewRestoreAction, restoreAction } from "@/app/actions/restore";
import type { RestorePlan } from "@/server/restore";

const MAX = 5 * 1024 * 1024;
const LABELS: [keyof RestorePlan["counts"], string, string][] = [["accounts", "account", "accounts"], ["transactions", "transaction", "transactions"], ["categories", "category", "categories"], ["bills", "bill", "bills"], ["budgets", "budget", "budgets"], ["goals", "goal", "goals"], ["debts", "loan or debt", "loans and debts"], ["notes", "review note", "review notes"]];

export function RestoreForm() {
  const [text, setText] = useState(""), [plan, setPlan] = useState<RestorePlan | null>(null), [error, setError] = useState(""), [pending, start] = useTransition();

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setPlan(null); setError(""); setText("");
    const f = e.target.files?.[0]; if (!f) return;
    if (f.size > MAX) { setError("That file is over 5 MB, which is larger than this page can restore."); return; }
    const t = await f.text(); setText(t);
    start(async () => { const r = await previewRestoreAction(t); if (r.ok) setPlan(r.plan); else setError(r.error); });
  }
  function go() { start(async () => { const r = await restoreAction(text); if (r?.error) setError(r.error); }); }

  return (
    <div className="max-w-2xl space-y-4">
      <section className="card space-y-2">
        <h2 className="text-xl font-bold">What this does</h2>
        <ul className="list-disc space-y-1 pl-5 text-ink-soft">
          <li>It works only in an empty household, so nothing is mixed in or doubled. To restore into a household that already has data, create a new household first.</li>
          <li>It brings back accounts and their balances, transactions, categories, bills, budgets, goals, loans and review notes.</li>
          <li>It does not bring back comments, bill payment history, sharing choices, connections, or anything that was hidden from the person who made the file. Everything restored starts private to you.</li>
          <li>Nothing is saved until you confirm the preview, and it is all or nothing.</li>
        </ul>
      </section>
      <section className="card">
        <label htmlFor="file" className="mb-1 block font-bold">Backup file (.json)</label>
        <input id="file" type="file" accept="application/json,.json" onChange={onFile} className="input" />
        <div role="status" aria-live="polite" className="mt-3">
          {pending && !plan && <p className="font-bold">Reading the file…</p>}
          {error && <p className="font-bold text-coral-deep">{error}</p>}
        </div>
      </section>
      {plan && (
        <section className="card space-y-3" aria-labelledby="pv">
          <h2 id="pv" className="text-xl font-bold">Preview: {plan.householdName} ({plan.currency})</h2>
          <ul className="grid grid-cols-2 gap-2">{LABELS.map(([k, one, many]) => <li key={k} className="rounded-2xl bg-paper px-3 py-2"><span className="text-xl font-extrabold">{plan.counts[k]}</span> <span className="text-ink-soft">{plan.counts[k] === 1 ? one : many}</span></li>)}</ul>
          {[...plan.skipped, ...plan.warnings].map((w, i) => <p key={i} className="rounded-2xl bg-sun-wash px-3 py-2 text-sm font-bold">{w}</p>)}
          <p className="text-sm text-ink-soft">This also sets the household currency, locale and time zone to match the file.</p>
          <button className="btn btn-primary" disabled={pending} onClick={go}>{pending ? "Restoring…" : "Restore this backup"}</button>
        </section>
      )}
    </div>
  );
}
