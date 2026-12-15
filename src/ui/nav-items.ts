import type { IconName } from "./icons";
import type { Key } from "@/i18n";

export interface NavItem { href: string; key: Key; icon: IconName }
export const SECTIONS: { key: Key; items: NavItem[] }[] = [
  { key: "nav.everyday", items: [
    { href: "/dashboard", key: "nav.home", icon: "home" },
    { href: "/transactions", key: "nav.activity", icon: "list" },
    { href: "/accounts", key: "nav.accounts", icon: "bank" },
    { href: "/bills", key: "nav.bills", icon: "calendar" },
    { href: "/alerts", key: "nav.alerts", icon: "bell" },
    { href: "/quick", key: "nav.quick", icon: "plus" },
  ] },
  { key: "nav.plan", items: [
    { href: "/budgets", key: "nav.budgets", icon: "list" },
    { href: "/rules", key: "nav.rules", icon: "sliders" },
    { href: "/goals", key: "nav.goals", icon: "sparkle" },
    { href: "/debts", key: "nav.debts", icon: "bank" },
    { href: "/forecast", key: "nav.forecast", icon: "clock" },
    { href: "/independence", key: "nav.independence", icon: "sparkle" },
  ] },
  { key: "nav.lookback", items: [
    { href: "/review", key: "nav.review", icon: "chat" },
    { href: "/reports", key: "nav.reports", icon: "chart" },
    { href: "/net-worth", key: "nav.networth", icon: "chart" },
    { href: "/suggestions", key: "nav.ideas", icon: "sparkle" },
  ] },
  { key: "nav.learn", items: [{ href: "/learn", key: "nav.lessons", icon: "book" }] },
  { key: "nav.household", items: [
    { href: "/household", key: "nav.householdPage", icon: "users" },
    { href: "/connections", key: "nav.connections", icon: "link" },
    { href: "/settings", key: "nav.data", icon: "sliders" },
    { href: "/privacy", key: "nav.privacy", icon: "shield" },
  ] },
];
export const ALL_ITEMS: NavItem[] = SECTIONS.flatMap((s) => s.items);

/** Translated labels, built on the server and passed to client components as plain data. */
export function navLabels(tr: (k: Key) => string) {
  return { sections: Object.fromEntries(SECTIONS.map((s) => [s.key, tr(s.key)])) as Record<string, string>, items: Object.fromEntries(ALL_ITEMS.map((i) => [i.href, tr(i.key)])) as Record<string, string>, more: tr("nav.more") };
}
export type NavLabels = ReturnType<typeof navLabels>;
