import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { getLang } from "@/server/lang";
import { t } from "@/i18n";
import { lessonBySlug } from "@/content/lessons";
import { PageHeader } from "@/ui/bits";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> { const l = lessonBySlug((await params).slug); return { title: l?.title ?? "Lesson" }; }

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await requireCtx();
  const lang = await getLang();
  const l = lessonBySlug((await params).slug);
  if (!l) notFound();
  return (
    <>
      <PageHeader back={{ href: "/learn", label: t(lang, "learn.back") }} title={lang === "hi" ? l.hi.title : l.title} subtitle={`${l.ages}. About ${l.minutes} minutes. ${lang === "hi" ? l.hi.summary : ""}`.trim()} />
      <article className="space-y-5">
        {l.sections.map((s) => (
          <section key={s.heading} className="card"><h2 className="mb-2 text-xl font-bold">{s.heading}</h2>
            <div className="max-w-prose space-y-3 text-ink">{s.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div></section>
        ))}
        <section className="card bg-sun-wash" aria-labelledby="act"><h2 id="act" className="mb-1 text-xl font-bold">{t(lang, "learn.tryFamily")}: {l.activity.title}</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">{l.activity.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></section>
        {l.tryIt && <p className="flex flex-wrap items-center gap-3"><span className="font-extrabold">{t(lang, "learn.tryInApp")}:</span>{l.tryIt.map((x) => <Link key={x.href} href={x.href} className="btn btn-secondary btn-small">{x.label}</Link>)}</p>}
        {l.sources.length > 0 && (
          <section className="card" aria-labelledby="src"><h2 id="src" className="mb-2 text-xl font-bold">{t(lang, "learn.sources")}</h2>
            <ul className="space-y-3">{l.sources.map((s, i) => <li key={i}><p className="font-bold">{s.cite}</p><p className="text-sm text-ink-soft">{s.note}</p></li>)}</ul>
            <p className="mt-3 text-sm text-ink-soft">These are book and article references, not links, so look them up in a library or a trusted archive. Historians sometimes disagree, and this is a short summary.</p></section>
        )}
      </article>
    </>
  );
}
