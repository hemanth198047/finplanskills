"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/transactions", label: "Activity", icon: "list" },
  { href: "/accounts", label: "Accounts", icon: "bank" },
  { href: "/bills", label: "Bills", icon: "calendar" },
  { href: "/budgets", label: "Budgets", icon: "list" },
  { href: "/goals", label: "Goals", icon: "sparkle" },
  { href: "/debts", label: "Debts", icon: "bank" },
  { href: "/forecast", label: "Forecast", icon: "clock" },
  { href: "/household", label: "Household", icon: "users" },
  { href: "/connections", label: "Connections", icon: "link" },
  { href: "/privacy", label: "Privacy", icon: "shield" },
];
const active = (path: string, href: string) => path === href || path.startsWith(href + "/");

export function SideNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {ITEMS.map((i) => (
        <Link key={i.href} href={i.href} className="side-link" aria-current={active(path, i.href) ? "page" : undefined}>
          <Icon name={i.icon} />{i.label}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  const left = ITEMS.slice(0, 2), right = ITEMS.slice(2, 4);
  const L = (i: (typeof ITEMS)[number]) => (
    <Link key={i.href} href={i.href} className="nav-link" aria-current={active(path, i.href) ? "page" : undefined}>
      <Icon name={i.icon} /><span>{i.label}</span>
    </Link>
  );
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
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
