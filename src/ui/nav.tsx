"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";
import { SECTIONS, ALL_ITEMS, type NavLabels } from "./nav-items";

const active = (path: string, href: string) => path === href || path.startsWith(href + "/");

export function SideNav({ labels }: { labels: NavLabels }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="-mr-2 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-2">
      {SECTIONS.map((s) => (
        <div key={s.key} className="flex flex-col gap-1">
          <p className="px-3 text-sm font-bold text-ink-soft">{labels.sections[s.key]}</p>
          {s.items.map((i) => (
            <Link key={i.href} href={i.href} className="side-link" aria-current={active(path, i.href) ? "page" : undefined}>
              <Icon name={i.icon} />{labels.items[i.href]}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function BottomNav({ labels }: { labels: NavLabels }) {
  const path = usePathname();
  const pick = (h: string) => ALL_ITEMS.find((i) => i.href === h)!;
  const left = [pick("/dashboard"), pick("/transactions")].map((i) => ({ href: i.href, label: labels.items[i.href], icon: i.icon }));
  const right = [pick("/bills"), { href: "/more", icon: "more" as const }].map((i) => ({ href: i.href, label: i.href === "/more" ? labels.more : labels.items[i.href], icon: i.icon }));
  const L = (i: { href: string; label: string; icon: Parameters<typeof Icon>[0]["name"] }) => (
    <Link key={i.href} href={i.href} className="nav-link" aria-current={active(path, i.href) ? "page" : undefined}>
      <Icon name={i.icon} /><span>{i.label}</span>
    </Link>
  );
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
      <div className="mx-auto flex max-w-lg items-center justify-around px-2 py-1.5">
        {left.map(L)}
        <Link href="/transactions/new" className="-mt-7 grid size-14 place-items-center rounded-full bg-sun text-ink shadow-[0_4px_0_var(--color-sun-deep)] ring-4 ring-paper" aria-label="Add a transaction">
          <Icon name="plus" size={28} />
        </Link>
        {right.map(L)}
      </div>
    </nav>
  );
}
