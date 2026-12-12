"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signupAction } from "@/app/actions/auth";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

export function SignupForm({ invite, householdName }: { invite: string; householdName?: string }) {
  const [state, action] = useActionState(signupAction, {});
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-1 text-4xl font-bold">{householdName ? `Join ${householdName}` : "Let’s get started"}</h1>
      <p className="mb-6 text-ink-soft">{householdName ? "Create your own login. You choose what you share." : "It takes about a minute. You can add real accounts or explore a fictional demo family."}</p>
      <form action={action} className="card space-y-4" noValidate>
        <Messages state={state} />
        <input type="hidden" name="invite" value={invite} />
        <Field label="What should we call you?" htmlFor="name"><input id="name" name="name" autoComplete="name" required maxLength={80} className="input" defaultValue={state.values?.name} /></Field>
        <Field label="Email" htmlFor="email"><input id="email" name="email" type="email" autoComplete="email" required className="input" defaultValue={state.values?.email} /></Field>
        <Field label="Password" htmlFor="password" hint="At least 10 characters. A few random words work well. We store only a scrambled version of it.">
          <input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} aria-describedby="password-hint" className="input" />
        </Field>
        <Submit className="btn btn-primary w-full" pendingText="Creating…">Create account</Submit>
      </form>
      <p className="mt-4 text-ink-soft">Already have an account? <Link className="font-extrabold text-violet" href={invite ? `/login?invite=${encodeURIComponent(invite)}` : "/login"}>Sign in</Link></p>
    </div>
  );
}
