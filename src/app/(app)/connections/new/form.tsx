"use client";
import { useActionState } from "react";
import { connectAction } from "@/app/actions/connections";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";
import { SimulatedBadge } from "@/ui/simulated";

const WHAT: Record<string, string> = { accounts: "Your account names and types", balances: "Account balances", transactions: "Your transactions (date, amount and description)" };

export function ConsentForm(p: { provider: string; institutions: { id: string; name: string }[]; maxDays: number; simulated: boolean; dataTypes: string[]; visibleTo: string; preview: string }) {
  const [state, action] = useActionState(connectAction, {});
  const options = [30, 90, 180].filter((d) => d <= p.maxDays);
  return (
    <form action={action} className="grid gap-5 lg:grid-cols-[3fr_2fr]" noValidate>
      <input type="hidden" name="provider" value={p.provider} />
      <div className="card space-y-4">
        <Messages state={state} />
        {p.simulated && <div className="flex items-center gap-2"><SimulatedBadge /><span className="text-ink-soft">Practice only. No real bank, no real money.</span></div>}
        <Field label="Institution" htmlFor="institution">
          <select id="institution" name="institution" className="input">{p.institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
        </Field>
        <Field label="How long should sharing last?" htmlFor="duration" hint="It stops by itself at the end. You can stop it sooner.">
          <select id="duration" name="duration" className="input sm:max-w-xs" defaultValue="90">{options.map((d) => <option key={d} value={d}>{d} days</option>)}</select>
        </Field>
        <fieldset>
          <legend className="mb-1 font-extrabold">What will be shared</legend>
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">{p.dataTypes.map((t) => <li key={t}>{WHAT[t] ?? t}</li>)}</ul>
        </fieldset>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="agree" value="1" className="mt-1 size-5 accent-[var(--color-violet)]" />
          <span><span className="font-extrabold">I have read this and I agree.</span> <span className="block text-ink-soft">I understand I can stop sharing at any time.</span></span>
        </label>
        <Submit pendingText="Connecting…">Agree and connect</Submit>
      </div>
      <aside className="card space-y-3" aria-labelledby="terms">
        <h2 id="terms" className="text-xl font-bold">What you are agreeing to</h2>
        <ul className="list-disc space-y-2 pl-5 text-ink-soft">
          <li>{p.simulated ? "This is a practice connection with made-up data." : "This app reads data from your bank. It cannot move money or make payments."}</li>
          <li>Read only. You never enter a bank password, PIN or one-time code here.</li>
          <li>The accounts will be visible to: {p.visibleTo}.</li>
          <li>When you stop, you choose to keep or delete what was imported.</li>
          <li>The access key is stored encrypted and is never shown in your browser.</li>
        </ul>
      </aside>
    </form>
  );
}
