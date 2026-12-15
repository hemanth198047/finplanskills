"use client";
import { useActionState, useState } from "react";
import { settleAction } from "@/app/actions/bills";
import { Messages, Submit } from "@/ui/forms";
import { Field, Money } from "@/ui/bits";

interface Match { id: string; reasons: string[]; description: string; account: string; date: string; amountMinor: number; currency: string }
type How = "link" | "record" | "mark_paid" | "skip";

export function PayForm(p: { income: boolean; locale: string; id: string; due: string; matches: Match[]; accounts: { id: string; name: string; currency: string }[]; defaultAccount: string; defaultDate: string; defaultAmount: string }) {
  const [state, action] = useActionState(settleAction, {});
  const v = state.values ?? {};
  const [how, setHow] = useState<How>((v.how as How) || (p.matches.length ? "link" : p.accounts.length ? "record" : "mark_paid"));
  const [txn, setTxn] = useState(v.txn || p.matches[0]?.id || "");
  const opt = (value: How, title: string, help: string, disabled = false) => (
    <label className="choice" key={value}><input type="radio" name="how" value={value} checked={how === value} disabled={disabled} onChange={() => setHow(value)} />
      <span className="choice-body block"><span className="block font-extrabold">{title}</span><span className="block text-sm text-ink-soft">{help}</span></span></label>
  );
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="id" value={p.id} /><input type="hidden" name="due" value={p.due} />
      <Messages state={state} />
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 text-xl font-bold">{p.income ? "How did it arrive?" : "How was it paid?"}</legend>
        {p.matches.length > 0 && opt("link", "It matches a payment I already have", "Link the transaction below.")}
        {opt("record", p.income ? "Record the money received" : "Record the payment now", "Adds a transaction to the account you choose.", p.accounts.length === 0)}
        {opt("mark_paid", p.income ? "Mark as received, no transaction" : "Mark as paid, no transaction", "It happened some other way, or is already tracked.")}
        {opt("skip", "Skip this one", "It did not happen or was not needed this time.")}
      </fieldset>

      {how === "link" && (
        <div className="card space-y-2">
          <h2 className="text-xl font-bold">Possible matches</h2>
          <p className="text-ink-soft">These are suggestions only. Nothing changes until you press the button.</p>
          {p.matches.map((m) => (
            <label key={m.id} className="choice"><input type="radio" name="txn" value={m.id} checked={txn === m.id} onChange={() => setTxn(m.id)} />
              <span className="choice-body block"><span className="flex flex-wrap justify-between gap-2"><span className="font-extrabold">{m.description || "Payment"}</span><Money minor={m.amountMinor} currency={m.currency} locale={p.locale} className="font-bold" /></span>
                <span className="block text-sm text-ink-soft">{m.account} · {m.date}</span><span className="block text-sm font-bold text-lagoon-deep">{m.reasons.join(" · ")}</span></span></label>
          ))}
        </div>
      )}
      {(how === "record" || how === "mark_paid") && (
        <div className="card grid gap-4 sm:grid-cols-2">
          {how === "record" && <Field label={p.income ? "Received into" : "Paid from"} htmlFor="account"><select id="account" name="account" className="input" defaultValue={v.account || p.defaultAccount}>{p.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></Field>}
          <Field label={p.income ? "Amount received" : "Amount paid"} htmlFor="amount"><input id="amount" name="amount" inputMode="decimal" className="input" defaultValue={v.amount || p.defaultAmount} /></Field>
          <Field label={p.income ? "Date received" : "Date paid"} htmlFor="date"><input id="date" name="date" type="date" className="input" defaultValue={v.date || p.defaultDate} /></Field>
        </div>
      )}
      <Submit pendingText="Saving…">{how === "skip" ? "Skip this payment" : how === "link" ? "Link this payment" : how === "record" ? (p.income ? "Record and mark received" : "Record and mark paid") : (p.income ? "Mark as received" : "Mark as paid")}</Submit>
    </form>
  );
}
