"use client";
import { useActionState, useState } from "react";
import { createGoalAction, updateGoalAction } from "@/app/actions/goals";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";
import { REPEAT_LABEL } from "@/domain/goals";

export interface GoalFormProps { id?: string; accounts: { id: string; name: string; currency: string }[]; defaults: Record<string, string>; currency: string; today: string; haveEmergency: boolean }

export function GoalForm({ id, accounts, defaults, currency, today, haveEmergency }: GoalFormProps) {
  const [state, action] = useActionState(id ? updateGoalAction : createGoalAction, {});
  const v = { ...defaults, ...(state.values ?? {}) };
  const [kind, setKind] = useState(v.kind || "goal");
  const KINDS = [
    { v: "goal", t: "A goal", h: "A holiday, a laptop, a deposit. A target and, if you like, a date." },
    { v: "sinking_fund", t: "A known expense", h: "School fees, insurance, a festival. Put a little aside each month so the bill is no shock." },
    { v: "emergency", t: "Emergency fund", h: "A cushion measured in months of essential spending.", off: haveEmergency },
  ];
  return (
    <form action={action} className="space-y-5" noValidate>
      {id && <><input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} /></>}
      <Messages state={state} />
      {!id && (
        <fieldset className="card">
          <legend className="mb-2 text-xl font-bold">What are you saving for?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {KINDS.map((k) => (
              <label key={k.v} className="choice"><input type="radio" name="kind" value={k.v} checked={kind === k.v} disabled={k.off} onChange={() => setKind(k.v)} />
                <span className="choice-body block"><span className="block font-extrabold">{k.t}</span><span className="block text-sm text-ink-soft">{k.off ? "You already have one." : k.h}</span></span></label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="card space-y-4">
        <Field label="Name" htmlFor="name"><input id="name" name="name" className="input" defaultValue={v.name} maxLength={80} required placeholder={kind === "emergency" ? "Emergency fund" : kind === "sinking_fund" ? "Car insurance" : "Goa holiday"} /></Field>
        {kind !== "emergency" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Target amount (${currency})`} htmlFor="target"><input id="target" name="target" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.target} placeholder="0.00" required /></Field>
            <Field label={kind === "sinking_fund" ? "Needed by" : "Target date (optional)"} htmlFor="targetDate" hint={kind === "sinking_fund" ? "The day the money will be needed." : "With a date we can say how much to set aside each month."}>
              <input id="targetDate" name="targetDate" type="date" min={today} className="input" defaultValue={v.targetDate} required={kind === "sinking_fund"} /></Field>
            {kind === "sinking_fund" && <Field label="Repeats" htmlFor="repeat"><select id="repeat" name="repeat" className="input" defaultValue={v.repeat || "none"}>{Object.entries(REPEAT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="How many months of essentials?" htmlFor="months" hint="Many people aim for 3 to 6 months. The right amount depends on your situation.">
              <select id="months" name="months" className="input" defaultValue={v.months || "6"}>{[1, 2, 3, 4, 5, 6, 9, 12, 18, 24].map((m) => <option key={m} value={m}>{m} month{m === 1 ? "" : "s"}</option>)}</select></Field>
            <Field label={`Your monthly essentials (${currency}, optional)`} htmlFor="essentials" hint="Leave empty and we will estimate it from your recent essential spending, once there is enough history.">
              <input id="essentials" name="essentials" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.essentials} placeholder="Estimate for me" /></Field>
          </div>
        )}
        {!id && <Field label={`Already set aside (${currency}, optional)`} htmlFor="starting"><input id="starting" name="starting" inputMode="decimal" autoComplete="off" className="input sm:max-w-xs" defaultValue={v.starting} placeholder="0.00" /></Field>}
      </div>
      <div className="card space-y-4">
        <Field label="Where is the money kept? (optional)" htmlFor="account" hint="Only a label. It lets us warn you if your goals add up to more than the account holds.">
          <select id="account" name="account" className="input" defaultValue={v.account}><option value="">Not tied to an account</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></Field>
        <fieldset>
          <legend className="mb-1 font-extrabold">Who can see this goal?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="choice"><input type="radio" name="visibility" value="household" defaultChecked={(v.visibility || "household") === "household"} /><span className="choice-body block"><span className="block font-extrabold">Everyone in the household</span><span className="block text-sm text-ink-soft">Adults can add money to it.</span></span></label>
            <label className="choice"><input type="radio" name="visibility" value="private" defaultChecked={v.visibility === "private"} /><span className="choice-body block"><span className="block font-extrabold">Only me</span><span className="block text-sm text-ink-soft">A surprise, or something personal.</span></span></label>
          </div>
        </fieldset>
        <Field label="Notes (optional)" htmlFor="notes"><textarea id="notes" name="notes" rows={2} className="input" defaultValue={v.notes} /></Field>
      </div>
      <Submit pendingText="Saving…">{id ? "Save changes" : "Add this goal"}</Submit>
    </form>
  );
}
