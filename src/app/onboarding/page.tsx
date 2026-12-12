import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser, contextForUser } from "@/server/context";
import { Logo } from "../(app)/layout";
import { OnboardingForm } from "./form";
import { demoAction } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Set up your household" };
export default async function Page() {
  const user = await requireUser();
  if (contextForUser(user)) redirect("/dashboard");
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center px-4 py-4"><Logo /></header>
      <main id="main" className="mx-auto max-w-3xl px-4 pb-16">
        <h1 className="text-4xl font-bold">Hi {user.display_name.split(" ")[0]}, let’s set up your household</h1>
        <p className="mt-1 mb-6 text-ink-soft">Three quick choices. You can change all of them later.</p>
        <OnboardingForm />
        <div className="card-flat mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-md text-ink-soft">Just want a look around first? Explore a made-up family with sample accounts. Everything in it is clearly marked as fictional.</p>
          <form action={demoAction}><button className="btn btn-secondary">Explore the demo family</button></form>
        </div>
      </main>
    </div>
  );
}
