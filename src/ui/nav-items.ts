import type { IconName } from "./icons";

export interface NavItem { href: string; label: string; icon: IconName }
export const SECTIONS: { title: string; items: NavItem[] }[] = [
  { title: "Everyday", items: [
    { href: "/dashboard", label: "Home", icon: "home" },
    { href: "/transactions", label: "Activity", icon: "list" },
    { href: "/accounts", label: "Accounts", icon: "bank" },
    { href: "/bills", label: "Bills", icon: "calendar" },
  ] },
  { title: "Plan", items: [
    { href: "/budgets", label: "Budgets", icon: "list" },
    { href: "/goals", label: "Goals", icon: "sparkle" },
    { href: "/debts", label: "Debts", icon: "bank" },
    { href: "/forecast", label: "Forecast", icon: "clock" },
  ] },
  { title: "Look back", items: [
    { href: "/review", label: "Monthly review", icon: "chat" },
    { href: "/suggestions", label: "Ideas", icon: "sparkle" },
  ] },
  { title: "Household", items: [
    { href: "/household", label: "Household", icon: "users" },
    { href: "/connections", label: "Connections", icon: "link" },
    { href: "/privacy", label: "Privacy", icon: "shield" },
  ] },
];
export const ALL_ITEMS: NavItem[] = SECTIONS.flatMap((s) => s.items);
