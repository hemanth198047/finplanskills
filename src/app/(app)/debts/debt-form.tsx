"use client";
import { useActionState } from "react";
import { createDebtAction, updateDebtAction } from "@/app/actions/debts";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";
import { DEBT_KINDS } from "@/server/debt-labels";

export function DebtForm({ id, accounts, defaults, currency }: { id?: string; accounts: { id: string; name: string }[]; defaults: Record<string, string>; currency: string }) {
  const [state, action] = useActionState(id ? updateDebtAction : createDebtAction, {});
  const v = { ...defaults, ...(state.values ?? {}) };
  return (
    <form action={action} className="space-y-5" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      <Messages state={state} />
      <div className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="name"><input id="name" name="name" className="input" defaultValue={v.name} maxLength={80} required placeholder="Home loan" /></Field>
          <Field label="Kind" htmlFor="kind"><select id="kind" name="kind" className="input" defaultValue={v.kind || "home_loan"}>{Object.entries(DEBT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Lender (optional)" htmlFor="lender"><input id="lender" name="lender" className="input" defaultValue={v.lender} placeholder="ICICI Bank" /></Field>
          <Field label={`Still owed today (${currency})`} htmlFor="balance" hint="Check your latest statement or loan app. You can update this any time."><input id="balance" name="balance" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.balance} required placeholder="0.00" /></Field>
          <Field label="Yearly interest rate (%)" htmlFor="rate" hint="From your loan letter or statement."><input id="rate" name="rate" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.rate} placeholder="9.5" /></Field>
          <Field label={`Monthly payment (${currency})`} htmlFor="payment" hint="Your EMI, or the minimum due on a card."><input id="payment" name="payment" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.payment} placeholder="0.00" /></Field>
          <Field label="Usually due on day (optional)" htmlFor="dueDay"><input id="dueDay" name="dueDay" type="number" min={1} max={31} className="input sm:max-w-[8rem]" defaultValue={v.dueDay} /></Field>
          <Field label="Linked account (optional)" htmlFor="account" hint="Only a label. Nothing is read from it."><select id="account" name="account" className="input" defaultValue={v.account}><option value="">None</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        </div>
      </div>
      <div className="card space-y-4">
        <fieldset>
          <legend className="mb-1 font-extrabold">Who can see this?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="choice"><input type="radio" name="visibility" value="household" defaultChecked={(v.visibility || "household") === "household"} /><span className="choice-body block"><span className="block font-extrabold">Everyone in the household</span><span className="block text-sm text-ink-soft">Adults can update it.</span></span></label>
            <label className="choice"><input type="radio" name="visibility" value="private" defaultChecked={v.visibility === "private"} /><span className="choice-body block"><span className="block font-extrabold">Only me</span><span className="block text-sm text-ink-soft">Left out of what others see.</span></span></label>
          </div>
        </fieldset>
        <Field label="Notes (optional)" htmlFor="notes"><textarea id="notes" name="notes" rows={2} className="input" defaultValue={v.notes} /></Field>
      </div>
      <Submit pendingText="Saving…">{id ? "Save changes" : "Add this"}</Submit>
    </form>
  );
}
