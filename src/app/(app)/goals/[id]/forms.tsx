"use client";
import { useActionState } from "react";
import { contributeAction, nextRoundAction, setTotalAction } from "@/app/actions/goals";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

export function MoneyForm({ id, currency, today }: { id: string; currency: string; today: string }) {
  const [state, action] = useActionState(contributeAction, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} />
      <Messages state={state} />
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">What are you doing?</legend>
        <label className="choice"><input type="radio" name="how" value="in" defaultChecked={v.how !== "out"} /><span className="choice-body block font-extrabold">Set money aside</span></label>
        <label className="choice"><input type="radio" name="how" value="out" defaultChecked={v.how === "out"} /><span className="choice-body block font-extrabold">Take money out</span></label>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Amount (${currency})`} htmlFor="amount"><input id="amount" name="amount" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.amount} placeholder="0.00" required /></Field>
        <Field label="Date" htmlFor="date"><input id="date" name="date" type="date" max={today} className="input" defaultValue={v.date || today} required /></Field>
      </div>
      <Field label="Note (optional)" htmlFor="note"><input id="note" name="note" className="input" maxLength={200} defaultValue={v.note} /></Field>
      <Submit pendingText="Saving…">Save</Submit>
    </form>
  );
}

export function TotalForm({ id, currency }: { id: string; currency: string }) {
  const [state, action] = useActionState(setTotalAction, {});
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} />
      <Messages state={state} />
      <Field label={`Total set aside now (${currency})`} htmlFor="total" hint="We record the difference as one entry, so the history stays honest."><input id="total" name="total" inputMode="decimal" autoComplete="off" className="input sm:max-w-xs" defaultValue={state.values?.total} required /></Field>
      <Submit pendingText="Saving…">Update total</Submit>
    </form>
  );
}

export function NextRoundForm({ id, currency }: { id: string; currency: string }) {
  const [state, action] = useActionState(nextRoundAction, {});
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} />
      <Messages state={state} />
      <Field label={`What did it cost this time? (${currency})`} htmlFor="spent" hint="We take that out of the amount set aside, keep any leftover, and move the date to the next round."><input id="spent" name="spent" inputMode="decimal" autoComplete="off" className="input sm:max-w-xs" defaultValue={state.values?.spent} placeholder="0.00" /></Field>
      <Submit pendingText="Saving…">Start the next round</Submit>
    </form>
  );
}
