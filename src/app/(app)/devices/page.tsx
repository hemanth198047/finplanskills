import type { Metadata } from "next";
import { requireUser } from "@/server/context";
import { listDevices } from "@/server/mobile";
import { NOTICES } from "@/server/forms";
import { first, type SP } from "@/server/period";
import { Notice, PageHeader, EmptyState } from "@/ui/bits";
import { revokeDeviceAction } from "@/app/actions/devices";

export const metadata: Metadata = { title: "Phones" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireUser(), sp = await searchParams, notice = NOTICES[first(sp.notice) ?? ""], devs = listDevices(u.id);
  return (
    <>
      <PageHeader back={{ href: "/settings", label: "Your data" }} title="Phones signed in" subtitle="These phones can see what you can see, and nothing more. Sign out any you no longer use or have lost." />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {devs.length === 0 ? <EmptyState title="No phones yet">When you sign in on the Hearth phone app, it shows up here.</EmptyState> : (
        <ul className="space-y-3">{devs.map((d) => (
          <li key={d.id} className="card flex flex-wrap items-center justify-between gap-3"><div><p className="font-extrabold">{d.name}</p><p className="text-sm text-ink-soft">Signed in {d.createdAt.slice(0, 10)}{d.lastUsedAt ? `, last used ${d.lastUsedAt.slice(0, 10)}` : ", not used yet"}</p></div>
            <form action={revokeDeviceAction}><input type="hidden" name="id" value={d.id} /><button className="btn btn-secondary btn-small">Sign out this phone</button></form></li>
        ))}</ul>
      )}
    </>
  );
}
