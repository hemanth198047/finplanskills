import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { getLang } from "@/server/lang";
import { t } from "@/i18n";
import { LESSONS } from "@/content/lessons";
import { PageHeader } from "@/ui/bits";

export const metadata: Metadata = { title: "Lessons" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireCtx();
  const lang = await getLang();
  return (
    <>
      <PageHeader title={t(lang, "learn.title")} subtitle={t(lang, "learn.subtitle")} />
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        {LESSONS.map((l) => (
          <li key={l.slug}><Link href={`/learn/${l.slug}`} className="card block h-full no-underline hover:border-violet">
            <h2 className="text-xl font-extrabold text-ink">{lang === "hi" ? l.hi.title : l.title}</h2>
            <p className="mt-1 text-ink-soft">{lang === "hi" ? l.hi.summary : l.summary}</p>
            <p className="mt-2 text-sm font-bold text-ink-soft">{l.ages}. About {l.minutes} minutes.</p>
          </Link></li>
        ))}
      </ul>
      <p className="mt-5 text-sm text-ink-soft">Lessons are general education, not financial advice. Historical sources are listed so you can check them yourself.</p>
    </>
  );
}
