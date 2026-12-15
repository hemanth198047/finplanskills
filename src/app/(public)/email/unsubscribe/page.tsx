import type { Metadata } from "next";
import { unsubscribeAction } from "@/app/actions/email";
import { tokenKnown } from "@/server/email";
import { first, type SP } from "@/server/period";

export const metadata: Metadata = { title: "Stop reminder emails", robots: { index: false } };
export const dynamic = "force-dynamic";

// The link in the email only opens this page. Nothing changes until the button is pressed, so mail scanners that open links do not trigger it.
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams, t = first(sp.t) ?? "", done = first(sp.done), err = first(sp.e);
  return (
    <section className="card mx-auto mt-6 max-w-lg space-y-3">
      <h1 className="font-display text-3xl font-extrabold">Stop reminder emails</h1>
      {done ? <p className="font-bold">Done. You will not get any more reminder emails from Hearth.</p>
        : err ? <p className="font-bold text-coral-deep" role="alert">{err.slice(0, 200)}</p>
        : t && tokenKnown(t) ? <form action={unsubscribeAction} className="space-y-3"><p className="text-ink-soft">Press the button to stop Hearth reminder emails.</p><input type="hidden" name="t" value={t} /><button className="btn btn-primary">Stop emails</button></form>
        : <p className="text-ink-soft">This link is not valid any more. If you want reminder emails, turn them on again from Alerts in Hearth.</p>}
    </section>
  );
}
