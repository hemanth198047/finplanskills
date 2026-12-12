"use client";
import { useActionState, useState } from "react";
import { createAccountAction } from "@/app/actions/accounts";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";
import { KIND_LABEL, VISIBILITY_LABEL, type AccountKind, type Visibility } from "@/domain/types";
import { CURRENCIES } from "@/domain/currencies";

const KIND_HELP: Record<string, string> = { cash: "Notes and coins you hold", bank: "Savings or current account", card: "What you owe on the card", deposit: "Fixed or recurring deposit", loan: "What you still owe", investment: "Funds, shares, pension", asset: "Property, vehicle, gold…", other: "Anything else" };

export function NewAccountForm({ currency, defaultVisibility }: { currency: string; defaultVisibility: Visibility }) {
  const [state, action] = useActionState(createAccountAction, {});
  const [kind, setKind] = useState<AccountKind>((state.values?.kind as AccountKind) || "bank");
  const owes = kind === "card" || kind === "loan";
  return (
    <form action={action} className="space-y-6" noValidate>
      <Messages state={state} />
      <fieldset>
        <legend className="mb-2 text-xl font-bold">What kind of account is it?</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(KIND_LABEL) as AccountKind[]).map((k) => (
            <label key={k} className="choice">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
              <span className="choice-body block"><span className="block font-extrabold">{KIND_LABEL[k]}</span><span className="block text-sm text-ink-soft">{KIND_HELP[k]}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="card grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" hint="Something you will recognise, like “Salary account”."><input id="name" name="name" required maxLength={80} className="input" defaultValue={state.values?.name} /></Field>
        <Field label="Currency" htmlFor="currency"><select id="currency" name="currency" className="input" defaultValue={state.values?.currency || currency}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <div className="sm:col-span-2">
          <Field label={owes ? "How much do you owe right now?" : "What is the balance today?"} htmlFor="balance" hint={owes ? "Enter it as a positive number. We know it is money you owe." : "Leave it empty if it is zero. You can correct it any time."}>
            <input id="balance" name="balance" inputMode="decimal" autoComplete="off" placeholder="0.00" className="input amount-input" defaultValue={state.values?.balance} />
          </Field>
        </div>
      </div>
      <fieldset>
        <legend className="mb-1 text-xl font-bold">Who can see this account?</legend>
        <p className="mb-2 text-ink-soft">You can change this at any time, and choose exact people on the account page.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(VISIBILITY_LABEL) as Visibility[]).map((v) => (
            <label key={v} className="choice">
              <input type="radio" name="visibility" value={v} defaultChecked={(state.values?.visibility || defaultVisibility) === v} />
              <span className="choice-body block"><span className="block font-extrabold">{VISIBILITY_LABEL[v].title}</span><span className="block text-sm text-ink-soft">{VISIBILITY_LABEL[v].help}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <Submit pendingText="Adding…">Add account</Submit>
    </form>
  );
}
