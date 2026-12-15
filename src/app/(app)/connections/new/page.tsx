import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCtx } from "@/server/context";
import { consentStatement, visibleToText } from "@/server/connections";
import { getAdapter } from "@/integrations/registry";
import { first, type SP } from "@/server/period";
import { PageHeader } from "@/ui/bits";
import { ConsentForm } from "./form";

export const metadata: Metadata = { title: "Agree to share data" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const adapter = getAdapter(first((await searchParams).provider) ?? "");
  if (!adapter) notFound();
  const cap = adapter.capabilities();
  const inst = cap.institutions[0];
  const text = consentStatement({ institution: inst.name, simulated: adapter.simulated, durationDays: 90, dataTypes: cap.dataTypes, visibleTo: visibleToText(ctx.household.sharing_style) });
  return (
    <>
      <PageHeader back={{ href: "/connections", label: "Connections" }} title={`Connect ${inst.name}`} subtitle="Read this first. Nothing is shared until you agree." />
      <ConsentForm provider={adapter.id} institutions={cap.institutions} maxDays={cap.maxDurationDays} simulated={adapter.simulated} dataTypes={cap.dataTypes} visibleTo={visibleToText(ctx.household.sharing_style)} preview={text} />
    </>
  );
}
