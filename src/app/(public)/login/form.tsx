"use client";
import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";

export function LoginForm({ invite }: { invite: string }) {
  const [state, action] = useActionState(loginAction, {});
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-1 text-4xl font-bold">Welcome back</h1>
      <p className="mb-6 text-ink-soft">Sign in to your household.</p>
      <form action={action} className="card space-y-4" noValidate>
        <Messages state={state} />
        <input type="hidden" name="invite" value={invite} />
        <Field label="Email" htmlFor="email"><input id="email" name="email" type="email" autoComplete="email" required className="input" defaultValue={state.values?.email} /></Field>
        <Field label="Password" htmlFor="password"><input id="password" name="password" type="password" autoComplete="current-password" required className="input" /></Field>
        <Submit className="btn btn-primary w-full" pendingText="Signing in…">Sign in</Submit>
      </form>
      <p className="mt-4 text-ink-soft">New here? <Link className="font-extrabold text-violet" href={invite ? `/signup?invite=${encodeURIComponent(invite)}` : "/signup"}>Create a household</Link></p>
    </div>
  );
}
