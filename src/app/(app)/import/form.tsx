"use client";
import { useActionState } from "react";
import { stageAction } from "@/app/actions/imports";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

export function UploadForm({ accounts, preselect }: { accounts: { id: string; name: string; kind: string }[]; preselect: string }) {
  const [state, action] = useActionState(stageAction, {});
  return (
    <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
      <form action={action} className="card space-y-4" noValidate>
        <Messages state={state} />
        <Field label="Which account is this for?" htmlFor="account" hint="Credit card and loan statements work too. Pick the matching card or loan account.">
          <select id="account" name="account" className="input" defaultValue={state.values?.account || preselect || accounts[0].id}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </Field>
        <Field label="Statement file" htmlFor="file" hint="Excel (.xlsx), CSV, text or PDF, up to 5 MB. The file is read once and not kept.">
          <input id="file" name="file" type="file" accept=".csv,.txt,.tsv,.xlsx,.xls,.pdf,application/pdf,text/csv,text/plain" className="input !py-2.5" required />
        </Field>
        <Submit pendingText="Reading the file…">Read the statement</Submit>
      </form>
      <aside className="card space-y-3" aria-labelledby="how">
        <h2 id="how" className="text-xl font-bold">Getting the file</h2>
        <p className="text-ink-soft">In net banking or the bank app, open the account statement, pick the dates, and choose <strong>Excel</strong>, <strong>CSV</strong> or <strong>text</strong> if it is offered, because those are the most reliable. ICICI, SBI and Bank of Baroda each list these options on their statement download screens, though menu names change from time to time.</p>
        <p className="text-ink-soft">If only PDF is offered, upload it. Hearth reads the text of the PDF (not scans or photos, and not password-locked files), shows every row for you to check, and will not save until you confirm you compared it with your statement. It was tested on made-up statements, so check the first few rows carefully.</p>
        <p className="text-sm text-ink-soft">We never ask for your banking password, PIN or one-time passwords. Importing a file you already downloaded needs none of them.</p>
      </aside>
    </div>
  );
}
