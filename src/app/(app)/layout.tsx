import Link from "next/link";
import { requireCtx } from "@/server/context";
import { SideNav, BottomNav } from "@/ui/nav";
import { DemoBadge } from "@/ui/bits";
import { Icon } from "@/ui/icons";
import { logoutAction } from "@/app/actions/auth";
import { getLang } from "@/server/lang";
import { t } from "@/i18n";
import { navLabels } from "@/ui/nav-items";
import { SignOutButton } from "@/ui/sign-out-button";

export function Logo() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2 no-underline">
      <span className="grid size-9 place-items-center rounded-full bg-sun text-ink shadow-[0_2px_0_var(--color-sun-deep)]" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3c3.2 3.1 5.5 5.9 5.5 9.2A5.5 5.5 0 0 1 12 17.7a5.5 5.5 0 0 1-5.5-5.5C6.5 10 8 8.6 9 7.3c.4 1.4 1.1 2.1 1.9 2.4C10.7 7.3 11 5.2 12 3Z" /></svg>
      </span>
      <span className="font-display text-2xl font-extrabold tracking-tight text-ink">Hearth</span>
    </Link>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const demo = ctx.household.is_demo === 1;
  const lang = await getLang();
  const tr = (k: Parameters<typeof t>[1]) => t(lang, k);
  const labels = navLabels(tr);
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[17rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col print:!hidden gap-6 border-r-2 border-line bg-white p-5 md:flex">
        <Logo />
        <Link href="/transactions/new" className="btn btn-primary"><Icon name="plus" size={20} />{tr("action.addTransaction")}</Link>
        <SideNav labels={labels} />
        <div className="mt-auto space-y-3">
          <div className="rounded-2xl bg-paper p-3">
            <p className="font-extrabold">{ctx.household.name}</p>
            <p className="text-sm text-ink-soft">{ctx.userName}</p>
            {demo && <div className="mt-2"><DemoBadge /></div>}
          </div>
          <form action={logoutAction}><SignOutButton label={tr("action.signOut")} /></form>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between border-b-2 border-line bg-white px-4 py-3 md:hidden print:hidden">
          <Logo />
          <form action={logoutAction}><SignOutButton label={tr("action.signOut")} iconOnly /></form>
        </header>
        {demo && (
          <div className="bg-coral-wash px-4 py-2 text-center text-sm font-bold text-[#7d1d12]">
            You are exploring a fictional demo family. Every name and number here is invented.
          </div>
        )}
        <main id="main" className="mx-auto w-full max-w-5xl px-4 pb-32 pt-6 sm:px-6 md:pb-12 md:pt-10">{children}</main>
      </div>
      <BottomNav labels={labels} />
    </div>
  );
}
