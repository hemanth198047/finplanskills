import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { SECTIONS } from "@/ui/nav-items";
import { getLang } from "@/server/lang";
import { t } from "@/i18n";
import { PageHeader } from "@/ui/bits";
import { Icon } from "@/ui/icons";

export const metadata: Metadata = { title: "More" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireCtx();
  const lang = await getLang();
  return (
    <>
      <PageHeader title={t(lang, "more.title")} subtitle={t(lang, "more.subtitle")} />
      <div className="space-y-6">
        {SECTIONS.map((s) => (
          <section key={s.key} aria-labelledby={`s-${s.key}`}>
            <h2 id={`s-${s.key}`} className="mb-2 text-xl font-bold">{t(lang, s.key)}</h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {s.items.map((i) => <li key={i.href}><Link href={i.href} className="card flex items-center gap-3 !p-4 no-underline hover:border-violet"><Icon name={i.icon} /><span className="font-extrabold text-ink">{t(lang, i.key)}</span></Link></li>)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
