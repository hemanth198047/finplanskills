"use client";
import { useActionState } from "react";
import { saveBudgetsAction } from "@/app/actions/budgets";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

interface Row { id: string; name: string; emoji: string; amount: string; rollover: boolean; average: string | null }

export function ManageForm({ rows, warn }: { rows: Row[]; warn: number }) {
  const [state, action] = useActionState(saveBudgetsAction, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <Messages state={state} />
      <div className="card">
        <div className="overflow-x-auto">
          <table className="data">
            <caption className="sr-only">Monthly budget for each category</caption>
            <thead><tr><th scope="col">Category</th><th scope="col">Monthly budget</th><th scope="col">Carry over what is left</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="font-bold"><span aria-hidden="true">{r.emoji}</span> {r.name}{r.average && <span className="block text-sm font-normal text-ink-soft">Recent average: about {r.average} a month</span>}</th>
                  <td><input name={`amt_${r.id}`} inputMode="decimal" autoComplete="off" defaultValue={r.amount} placeholder="No budget" aria-label={`Monthly budget for ${r.name}`} className="input !min-h-10 !py-1.5 sm:max-w-40" /></td>
                  <td><input type="checkbox" name={`roll_${r.id}`} value="1" defaultChecked={r.rollover} aria-label={`Carry over unspent money for ${r.name}`} className="size-5 accent-[var(--color-violet)]" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-ink-soft">Carry over adds unspent money to next month. Overspending is not carried forward as a debt.</p>
      </div>
      <div className="card">
        <Field label="Warn me when I have used" htmlFor="warn" hint="A budget shows “getting close” at this point.">
          <select id="warn" name="warn" defaultValue={String(warn)} className="input sm:max-w-xs">{[60, 70, 80, 90].map((p) => <option key={p} value={p}>{p}% of the budget</option>)}</select>
        </Field>
      </div>
      <Submit pendingText="Saving…">Save budgets</Submit>
    </form>
  );
}
