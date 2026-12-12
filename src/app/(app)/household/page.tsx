import type { Metadata } from "next";
import Link from "next/link";
import { requireCtx } from "@/server/context";
import { listMembers, pendingInvites } from "@/server/households";
import { first, type SP } from "@/server/period";
import { NOTICES } from "@/server/forms";
import { Notice, PageHeader, DemoBadge } from "@/ui/bits";
import { ROLE_LABEL, type Role } from "@/domain/types";
import { formatDay } from "@/ui/format";
import { InviteForm, AddMemberForm, SettingsForm } from "./forms";
import { revokeInviteAction, roleAction, removeMemberAction } from "@/app/actions/household";

export const metadata: Metadata = { title: "Household" };
export const dynamic = "force-dynamic";

const STYLE_LABEL: Record<string, string> = { shared: "Fully shared", partly_shared: "Partly shared", mostly_separate: "Mostly separate", shared_goals_private_accounts: "Shared goals, private accounts" };
const ROLE_HELP: Record<Role, string> = {
  owner: "Manages settings and roles.", adult: "Can invite people and manage their own accounts.", teen: "Sees what is shared with the household.",
  child: "Sees totals only, unless someone shares more.", dependent: "Sees totals only, unless someone shares more.",
};

export default async function HouseholdPage({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const notice = NOTICES[first(sp.notice) ?? ""];
  const members = listMembers(ctx);
  const invites = pendingInvites(ctx);
  const canInvite = ctx.role === "owner" || ctx.role === "adult";
  const isOwner = ctx.role === "owner";
  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <PageHeader title={ctx.household.name} subtitle={<span className="flex flex-wrap items-center gap-2">{STYLE_LABEL[ctx.household.sharing_style]} · {ctx.household.currency} · {ctx.household.time_zone.replace("_", " ")} {ctx.household.is_demo ? <DemoBadge /> : null}</span>} />

      <section className="card mb-5" aria-labelledby="people">
        <h2 id="people" className="mb-1 text-2xl font-bold">People</h2>
        <p className="mb-3 text-ink-soft">Roles set age-appropriate defaults. Each person still chooses what to share from their own accounts.</p>
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full font-display text-lg font-bold text-white" style={{ background: m.color }} aria-hidden="true">{m.display_name.slice(0, 1).toUpperCase()}</span>
                <span><span className="block font-extrabold">{m.display_name}{m.id === ctx.memberId ? " (you)" : ""}</span>
                  <span className="block text-sm text-ink-soft">{ROLE_LABEL[m.role]} · {m.user_id ? "has a login" : "profile managed by an adult"}</span>
                  <span className="block text-sm text-ink-soft">{ROLE_HELP[m.role]}</span></span>
              </span>
              {isOwner && m.role !== "owner" && (
                <span className="flex flex-wrap items-center gap-2">
                  <form action={roleAction} className="flex items-center gap-2"><input type="hidden" name="id" value={m.id} />
                    <label className="sr-only" htmlFor={`r-${m.id}`}>Role for {m.display_name}</label>
                    <select id={`r-${m.id}`} name="role" defaultValue={m.role} className="input !w-auto !min-h-10 !py-1">{(["adult", "teen", "child", "dependent"] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
                    <button className="btn btn-secondary btn-small">Update</button></form>
                  <form action={removeMemberAction}><input type="hidden" name="id" value={m.id} /><button className="btn btn-danger btn-small" aria-label={`Remove ${m.display_name}`}>Remove</button></form>
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {canInvite && (
        <div className="mb-5 grid gap-5 lg:grid-cols-2">
          <section className="card" aria-labelledby="inv">
            <h2 id="inv" className="mb-1 text-2xl font-bold">Invite someone with a login</h2>
            <p className="mb-3 text-ink-soft">You get a private link to share however you like. They create their own login and only see what is shared with them.</p>
            <InviteForm />
            {invites.length > 0 && (
              <div className="mt-4"><h3 className="mb-1 font-extrabold">Waiting to join</h3>
                <ul className="divide-y divide-line">{invites.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2"><span>{i.invited_name} <span className="text-sm text-ink-soft">({ROLE_LABEL[i.role]}, until {formatDay(i.expires_at.slice(0, 10), ctx.household.locale)})</span></span>
                    <form action={revokeInviteAction}><input type="hidden" name="id" value={i.id} /><button className="btn btn-quiet btn-small">Cancel</button></form></li>))}</ul></div>
            )}
          </section>
          <section className="card" aria-labelledby="addm">
            <h2 id="addm" className="mb-1 text-2xl font-bold">Add a family member without a login</h2>
            <p className="mb-3 text-ink-soft">For young children or dependents. An adult manages their profile, and they can be given an allowance account, a goal, or a chore later.</p>
            <AddMemberForm />
          </section>
        </div>
      )}

      {isOwner && (
        <section className="card" aria-labelledby="set"><h2 id="set" className="mb-3 text-2xl font-bold">Household settings</h2>
          <SettingsForm name={ctx.household.name} style={ctx.household.sharing_style} /></section>
      )}
      <p className="mt-6 text-ink-soft">Wondering what we store and who can see it? Read <Link href="/privacy" className="font-extrabold text-violet">Privacy and trust</Link>.</p>
    </>
  );
}
