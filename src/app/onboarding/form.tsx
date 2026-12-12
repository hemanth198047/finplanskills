"use client";
import { useActionState, useEffect, useState } from "react";
import { onboardingAction } from "@/app/actions/auth";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";
import { CURRENCIES, CURRENCY_NAME, TIME_ZONES } from "@/domain/currencies";

const STYLES = [
  { v: "partly_shared", t: "Partly shared", d: "We share the main accounts and bills. Everyone keeps some things to themselves." },
  { v: "shared", t: "Fully shared", d: "Most of our money is in one pot, and we are happy to see it together." },
  { v: "mostly_separate", t: "Mostly separate", d: "Each of us manages our own money. We only meet over a few shared things." },
  { v: "shared_goals_private_accounts", t: "Shared goals, private accounts", d: "Our accounts are private. We share bills and goals we work on together." },
];

export function OnboardingForm() {
  const [state, action] = useActionState(onboardingAction, {});
  const [tz, setTz] = useState(state.values?.timeZone || "Asia/Kolkata");
  useEffect(() => { try { setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"); } catch {} }, []);
  const zones = TIME_ZONES.includes(tz) ? TIME_ZONES : [tz, ...TIME_ZONES];
  return (
    <form action={action} className="space-y-6" noValidate>
      <Messages state={state} />
      <div className="card grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Household name" htmlFor="name"><input id="name" name="name" required maxLength={80} placeholder="The Rao family" className="input" defaultValue={state.values?.name} /></Field></div>
        <Field label="Currency" htmlFor="currency" hint="Used for totals. You can add accounts in other currencies later.">
          <select id="currency" name="currency" className="input" defaultValue={state.values?.currency || "INR"}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}: {CURRENCY_NAME[c]}</option>)}
          </select>
        </Field>
        <Field label="Time zone" htmlFor="timeZone" hint="So “today” and due dates fall on the right day.">
          <select id="timeZone" name="timeZone" className="input" value={tz} onChange={(e) => setTz(e.target.value)}>
            {zones.map((z) => <option key={z} value={z}>{z.replace("_", " ")}</option>)}
          </select>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1 text-2xl font-bold">How does your household handle money?</legend>
        <p className="mb-3 text-ink-soft">This only sets friendly defaults. You always choose the sharing for each account.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {STYLES.map((s) => (
            <label key={s.v} className="choice">
              <input type="radio" name="style" value={s.v} defaultChecked={(state.values?.style || "partly_shared") === s.v} />
              <span className="choice-body block"><span className="block font-extrabold">{s.t}</span><span className="block text-ink-soft">{s.d}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <Submit pendingText="Creating…">Create my household</Submit>
    </form>
  );
}
