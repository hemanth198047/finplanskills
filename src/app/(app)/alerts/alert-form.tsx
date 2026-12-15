"use client";
import { useActionState } from "react";
import { saveAlertsAction } from "@/app/actions/insight";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

export function AlertForm({ currency, low, large }: { currency: string; low: string; large: string }) {
  const [state, action] = useActionState(saveAlertsAction, {});
  const v = { low, large, ...(state.values ?? {}) };
  return (
    <form action={action} className="space-y-4" noValidate>
      <Messages state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Tell me when a cash, bank or deposit account falls below (${currency})`} htmlFor="low" hint="Leave empty for no low-balance alerts."><input id="low" name="low" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.low} /></Field>
        <Field label={`Tell me about any single payment of (${currency}) or more`} htmlFor="large" hint="Looks at the last 7 days. Leave empty for none."><input id="large" name="large" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.large} /></Field>
      </div>
      <Submit pendingText="Saving…">Save alert settings</Submit>
    </form>
  );
}
