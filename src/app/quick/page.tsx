import type { Metadata } from "next";
import { QuickAdd } from "./quick-add";

export const metadata: Metadata = { title: "Quick add" };
// Static on purpose: this page holds no personal data, so it can be kept for offline use.
export default function Page() {
  return (
    <main id="main" className="mx-auto max-w-lg px-4 py-6">
      <p className="mb-3"><a href="/dashboard" className="font-bold text-violet underline">Back to Hearth</a></p>
      <QuickAdd />
    </main>
  );
}
