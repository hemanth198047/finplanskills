import type { IconName } from "./icons";

export interface NavItem { href: string; label: string; icon: IconName }
export const SECTIONS: { title: string; items: NavItem[] }[] = [
  { title: "Everyday", items: [
    { href: "/dashboard", label: "Home", icon: "home" },
    { href: "/transactions", label: "Activity", icon: "list" },
    { href: "/accounts", label: "Accounts", icon: "bank" },
    { href: "/bills", label: "Bills", icon: "calendar" },
    { href: "/alerts", label: "Alerts", icon: "bell" },
  ] },
  { title: "Plan", items: [
    { href: "/budgets", label: "Budgets", icon: "list" },
    { href: "/goals", label: "Goals", icon: "sparkle" },
    { href: "/debts", label: "Debts", icon: "bank" },
    { href: "/forecast", label: "Forecast", icon: "clock" },
    { href: "/independence", label: "Independence", icon: "sparkle" },
  ] },
  { title: "Look back", items: [
    { href: "/review", label: "Monthly review", icon: "chat" },
    { href: "/reports", label: "Reports", icon: "chart" },
    { href: "/net-worth", label: "Net worth", icon: "chart" },
    { href: "/suggestions", label: "Ideas", icon: "sparkle" },
  ] },
  { title: "Household", items: [
    { href: "/household", label: "Household", icon: "users" },
    { href: "/connections", label: "Connections", icon: "link" },
    { href: "/settings", label: "Your data", icon: "sliders" },
    { href: "/privacy", label: "Privacy", icon: "shield" },
  ] },
];
export const ALL_ITEMS: NavItem[] = SECTIONS.flatMap((s) => s.items);
