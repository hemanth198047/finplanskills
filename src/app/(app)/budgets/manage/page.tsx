import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireCtx, canManageHousehold } from "@/server/context";
import { listBudgetSettings, recentAverages } from "@/server/budgets";
import { listCategories } from "@/server/transactions";
import { minorToMajor, currencyExponent } from "@/domain/money";
import { PageHeader } from "@/ui/bits";
import { ManageForm } from "./form";

export const metadata: Metadata = { title: "Set budgets" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await requireCtx();
  if (!canManageHousehold(ctx.role)) redirect("/budgets?notice=forbidden");
  const { currency, locale } = ctx.household;
  const settings = new Map(listBudgetSettings(ctx).map((b) => [b.category_id, b]));
  const avg = recentAverages(ctx);
  const fmt = (minor: number) => minorToMajor(minor, currency).toFixed(currencyExponent(currency));
  const rows = listCategories(ctx).filter((c) => c.tier !== "income").map((c) => ({
    id: c.id, name: c.name, emoji: c.emoji, amount: settings.has(c.id) ? fmt(settings.get(c.id)!.amount_minor) : "", rollover: !!settings.get(c.id)?.rollover,
    average: avg.get(c.id) ? new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(minorToMajor(avg.get(c.id)!, currency)) : null,
  }));
  const warn = [...settings.values()][0]?.warn_percent ?? 80;
  return (
    <>
      <PageHeader back={{ href: "/budgets", label: "Budgets" }} title="Set budgets" subtitle={`Monthly limits in ${currency}. Leave a category empty if you do not want a budget for it.`} />
      <ManageForm rows={rows} warn={warn} />
    </>
  );
}
