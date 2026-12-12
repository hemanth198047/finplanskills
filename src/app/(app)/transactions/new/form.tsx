"use client";
import { useActionState, useState } from "react";
import { createTxAction } from "@/app/actions/transactions";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

type Type = "expense" | "income" | "transfer" | "refund" | "lend" | "borrow" | "repay";
const TYPES: { v: Type; label: string; help: string }[] = [
  { v: "expense", label: "Spent", help: "Money you paid" },
  { v: "income", label: "Received", help: "Salary, rent, gifts…" },
  { v: "transfer", label: "Moved", help: "Between your own accounts" },
  { v: "refund", label: "Refund", help: "Money back from a purchase" },
  { v: "lend", label: "Lent", help: "You lent money to someone" },
  { v: "borrow", label: "Borrowed", help: "Someone lent you money" },
  { v: "repay", label: "Repayment", help: "Paid back or got back" },
];
interface Props {
  accounts: { id: string; name: string; currency: string }[]; categories: { id: string; name: string; emoji: string; tier: string }[];
  members: { id: string; name: string }[]; today: string; me: string; defaultAccount: string; defaultScope: "shared" | "personal";
}

export function NewTxForm({ accounts, categories, members, today, me, defaultAccount, defaultScope }: Props) {
  const [state, action] = useActionState(createTxAction, {});
  const v = state.values ?? {};
  const [type, setType] = useState<Type>((v.type as Type) || "expense");
  const [acct, setAcct] = useState(v.account || defaultAccount);
  const cur = accounts.find((a) => a.id === acct)?.currency ?? "";
  const cats = categories.filter((c) => (type === "income" ? c.tier === "income" : c.tier !== "income"));
  const showCategory = type === "expense" || type === "income" || type === "refund";
  return (
    <form action={action} className="space-y-5" noValidate>
      <Messages state={state} />
      <fieldset>
        <legend className="sr-only">What happened?</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {TYPES.map((t) => (
            <label key={t.v} className="choice">
              <input type="radio" name="type" value={t.v} checked={type === t.v} onChange={() => setType(t.v)} />
              <span className="choice-body block !rounded-full !px-4 !py-2"><span className="font-extrabold">{t.label}</span></span>
            </label>
          ))}
        </div>
        <p className="hint mt-2">{TYPES.find((t) => t.v === type)?.help}</p>
      </fieldset>

      <div className="card space-y-4">
        <Field label={`Amount${cur ? ` (${cur})` : ""}`} htmlFor="amount">
          <input id="amount" name="amount" inputMode="decimal" autoComplete="off" placeholder="0.00" required className="input amount-input" defaultValue={v.amount} autoFocus />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={type === "transfer" ? "From account" : type === "income" || type === "refund" || type === "borrow" ? "Into account" : "Account"} htmlFor="account">
            <select id="account" name="account" className="input" value={acct} onChange={(e) => setAcct(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select>
          </Field>
          {type === "transfer" ? (
            <Field label="To account" htmlFor="toAccount">
              <select id="toAccount" name="toAccount" className="input" defaultValue={v.toAccount}><option value="">Choose…</option>{accounts.filter((a) => a.id !== acct).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select>
            </Field>
          ) : (
            <Field label="Date" htmlFor="date"><input id="date" name="date" type="date" defaultValue={v.date || today} className="input" required /></Field>
          )}
          {type === "transfer" && <Field label="Date" htmlFor="date"><input id="date" name="date" type="date" defaultValue={v.date || today} className="input" required /></Field>}
        </div>

        {type !== "transfer" && (
          <Field label="What was it for?" htmlFor="description" hint="Optional. A few words help you remember.">
            <input id="description" name="description" maxLength={120} className="input" defaultValue={v.description} placeholder={type === "income" ? "Salary, rent received…" : "Vegetables, auto fare…"} />
          </Field>
        )}
        {showCategory && (
          <Field label="Category" htmlFor="category" hint="You can leave this empty and fix it later.">
            <select id="category" name="category" className="input" defaultValue={v.category}><option value="">No category yet</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select>
          </Field>
        )}
        {(type === "lend" || type === "borrow" || type === "repay") && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="With whom?" htmlFor="counterparty"><input id="counterparty" name="counterparty" maxLength={80} className="input" defaultValue={v.counterparty} /></Field>
            {type === "repay" && (
              <Field label="Direction" htmlFor="direction"><select id="direction" name="direction" className="input" defaultValue={v.direction || "out"}><option value="out">I paid someone back</option><option value="in">Someone paid me back</option></select></Field>
            )}
          </div>
        )}
        {type !== "transfer" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Paid or received by" htmlFor="payer"><select id="payer" name="payer" className="input" defaultValue={v.payer || me}>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
            <Field label="Is this shared?" htmlFor="scope" hint="Shared items count towards household views.">
              <select id="scope" name="scope" className="input" defaultValue={v.scope || defaultScope}><option value="personal">Personal</option><option value="shared">Shared with the household</option></select>
            </Field>
          </div>
        )}
        <Field label="Note" htmlFor="notes"><textarea id="notes" name="notes" maxLength={500} className="input" defaultValue={v.notes} /></Field>
      </div>

      {state.warning && <input type="hidden" name="confirmDuplicate" value="1" />}
      <div className="flex flex-wrap gap-3">
        <Submit pendingText="Saving…">{state.warning ? "Yes, save it anyway" : type === "transfer" ? "Save transfer" : "Save"}</Submit>
        {state.warning && <a href="/transactions" className="btn btn-secondary">No, cancel</a>}
      </div>
    </form>
  );
}
