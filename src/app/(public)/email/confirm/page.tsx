import type { Metadata } from "next";
import { confirmEmailAction } from "@/app/actions/email";
import { tokenKnown } from "@/server/email";
import { first, type SP } from "@/server/period";

export const metadata: Metadata = { title: "Confirm reminder emails", robots: { index: false } };
export const dynamic = "force-dynamic";

// The link in the email only opens this page. Nothing changes until the button is pressed, so mail scanners that open links do not trigger it.
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams, t = first(sp.t) ?? "", done = first(sp.done), err = first(sp.e);
  return (
    <section className="card mx-auto mt-6 max-w-lg space-y-3">
      <h1 className="font-display text-3xl font-extrabold">Confirm reminder emails</h1>
      {done ? <p className="font-bold">Done. Hearth will email you when something needs a look. You can stop them any time from the link in each email, or from Alerts.</p>
        : err ? <p className="font-bold text-coral-deep" role="alert">{err.slice(0, 200)}</p>
        : t && tokenKnown(t) ? <form action={confirmEmailAction} className="space-y-3"><p className="text-ink-soft">Press Confirm to turn on Hearth reminder emails for this address.</p><input type="hidden" name="t" value={t} /><button className="btn btn-primary">Confirm</button></form>
        : <p className="text-ink-soft">This link is not valid any more. If you want reminder emails, turn them on again from Alerts in Hearth.</p>}
    </section>
  );
}
