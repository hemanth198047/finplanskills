"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCtx } from "@/server/context";
import * as H from "@/server/households";
import { s, friendly, type FormState } from "@/server/forms";
import type { Role, SharingStyle } from "@/domain/types";

export async function inviteAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const name = s(fd, "name"), role = s(fd, "role") as Exclude<Role, "owner">;
  if (!name) return { error: "Enter the name of the person you are inviting.", values: { name } };
  if (!["adult", "teen", "child", "dependent"].includes(role)) return { error: "Choose a role.", values: { name } };
  try {
    const { token } = H.createInvite(ctx, name, role);
    const base = process.env.APP_URL || "http://localhost:3000";
    revalidatePath("/household");
    return { ok: `Invitation ready for ${name}. Share this private link. It works once and expires in 7 days.`, link: `${base}/invite/${token}` };
  } catch (e) { return { error: friendly(e), values: { name } }; }
}

export async function revokeInviteAction(fd: FormData) {
  const ctx = await requireCtx();
  try { H.revokeInvite(ctx, s(fd, "id")); } catch { redirect("/household?notice=failed"); }
  redirect("/household?notice=invite_gone");
}

export async function addMemberAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const name = s(fd, "name"), role = s(fd, "role") as Role;
  if (!name) return { error: "Enter a name.", values: { name } };
  if (!["adult", "teen", "child", "dependent"].includes(role)) return { error: "Choose a role.", values: { name } };
  try { H.addManagedMember(ctx, name, role); } catch (e) { return { error: friendly(e), values: { name } }; }
  redirect("/household?notice=member_added");
}

export async function roleAction(fd: FormData) {
  const ctx = await requireCtx();
  try { H.changeMemberRole(ctx, s(fd, "id"), s(fd, "role") as Role); } catch { redirect("/household?notice=failed"); }
  redirect("/household?notice=role");
}
export async function removeMemberAction(fd: FormData) {
  const ctx = await requireCtx();
  try { H.removeMember(ctx, s(fd, "id")); } catch (e) { redirect("/household?notice=failed"); }
  redirect("/household?notice=member_removed");
}
export async function settingsAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx();
  const name = s(fd, "name"), style = s(fd, "style") as SharingStyle;
  if (!name) return { error: "A household needs a name." };
  try { H.updateHouseholdSettings(ctx, { name, sharingStyle: style }); } catch (e) { return { error: friendly(e) }; }
  redirect("/household?notice=settings");
}
