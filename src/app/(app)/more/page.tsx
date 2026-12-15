import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { SECTIONS } from "@/ui/nav-items";
import { PageHeader } from "@/ui/bits";
import { Icon } from "@/ui/icons";

export const metadata: Metadata = { title: "More" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireCtx();
  return (
    <>
      <PageHeader title="Everything in Hearth" subtitle="Every part of the app, in one place." />
      <div className="space-y-6">
        {SECTIONS.map((s) => (
          <section key={s.title} aria-labelledby={`s-${s.title}`}>
            <h2 id={`s-${s.title}`} className="mb-2 text-xl font-bold">{s.title}</h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {s.items.map((i) => <li key={i.href}><Link href={i.href} className="card flex items-center gap-3 !p-4 no-underline hover:border-violet"><Icon name={i.icon} /><span className="font-extrabold text-ink">{i.label}</span></Link></li>)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
