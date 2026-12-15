"use client";
import { useActionState } from "react";
import { balanceAction } from "@/app/actions/debts";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

export function BalanceForm({ id, currency }: { id: string; currency: string }) {
  const [state, action] = useActionState(balanceAction, {});
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} /><Messages state={state} />
      <Field label={`Owed today (${currency})`} htmlFor="balance" hint="Earlier figures stay in the history below."><input id="balance" name="balance" inputMode="decimal" autoComplete="off" className="input sm:max-w-xs" defaultValue={state.values?.balance} required /></Field>
      <Submit pendingText="Saving…">Update balance</Submit>
    </form>
  );
}
