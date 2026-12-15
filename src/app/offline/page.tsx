import type { Metadata } from "next";
export const metadata: Metadata = { title: "You are offline" };
export default function Page() {
  return (
    <main id="main" className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="font-display text-3xl font-extrabold">You are offline</h1>
      <p className="mt-3 text-ink-soft">Hearth needs a connection to show your money. You can still note a spend and it will save when you are back online.</p>
      <p className="mt-6"><a href="/quick" className="btn btn-primary">Open Quick add</a></p>
    </main>
  );
}
