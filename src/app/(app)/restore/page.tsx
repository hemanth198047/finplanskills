import type { Metadata } from "next";
import { requireCtx } from "@/server/context";
import { PageHeader } from "@/ui/bits";
import { RestoreForm } from "./restore-form";

export const metadata: Metadata = { title: "Restore a backup" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireCtx();
  return (
    <>
      <PageHeader back={{ href: "/settings", label: "Your data" }} title="Restore a backup" subtitle="Rebuild a household from a file you downloaded from Your data." />
      <RestoreForm />
    </>
  );
}
