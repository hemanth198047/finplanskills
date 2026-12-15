"use client";
import { useActionState } from "react";
import { deleteAccountAction, deleteHouseholdAction } from "@/app/actions/insight";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

export function DeleteHouseholdForm({ householdName }: { householdName: string }) {
  const [state, action] = useActionState(deleteHouseholdAction, {});
  return (
    <form action={action} className="space-y-3" noValidate>
      <Messages state={state} />
      <Field label={`Type the household name (${householdName}) to confirm`} htmlFor="hname"><input id="hname" name="name" className="input" autoComplete="off" /></Field>
      <Field label="Your password" htmlFor="hpw"><input id="hpw" name="password" type="password" className="input" autoComplete="current-password" /></Field>
      <Submit pendingText="Deleting…" className="btn btn-danger">Delete the household and everything in it</Submit>
    </form>
  );
}
export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccountAction, {});
  return (
    <form action={action} className="space-y-3" noValidate>
      <Messages state={state} />
      <Field label="Type DELETE to confirm" htmlFor="dconf"><input id="dconf" name="confirm" className="input" autoComplete="off" /></Field>
      <Field label="Your password" htmlFor="dpw"><input id="dpw" name="password" type="password" className="input" autoComplete="current-password" /></Field>
      <Submit pendingText="Deleting…" className="btn btn-danger">Delete my account</Submit>
    </form>
  );
}
