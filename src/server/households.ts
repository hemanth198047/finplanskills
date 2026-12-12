import crypto from "node:crypto";
import { db, newId, nowIso, tx } from "./db.ts";
import { hashToken } from "./auth.ts";
import { audit } from "./audit.ts";
import { DEFAULT_CATEGORIES } from "@/domain/categories";
import type { Ctx } from "./context.ts";
import type { Role, SharingStyle, Visibility } from "@/domain/types";

const COLORS = ["#0FA3A3", "#FF6B57", "#7C5CFC", "#F5A300", "#2F7DF6", "#E5489A", "#2EA043", "#8A5A2B"];

export interface HouseholdInput { name: string; currency: string; locale: string; timeZone: string; sharingStyle: SharingStyle }

export function createHousehold(userId: string, userName: string, input: HouseholdInput, opts: { isDemo?: boolean } = {}) {
  const d = db();
  return tx(d, () => {
    const hid = newId(), mid = newId(), now = nowIso();
    d.prepare("INSERT INTO households(id,name,currency,locale,time_zone,sharing_style,is_demo,created_at) VALUES (?,?,?,?,?,?,?,?)")
      .run(hid, input.name.trim(), input.currency, input.locale, input.timeZone, input.sharingStyle, opts.isDemo ? 1 : 0, now);
    d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)")
      .run(mid, hid, userId, userName, "owner", COLORS[0], now);
    const ins = d.prepare("INSERT INTO categories(id,household_id,name,emoji,tier) VALUES (?,?,?,?,?)");
    for (const c of DEFAULT_CATEGORIES) ins.run(newId(), hid, c.name, c.emoji, c.tier);
    audit({ householdId: hid, userId, action: "household.created", targetType: "household", targetId: hid });
    return { householdId: hid, memberId: mid };
  });
}

/** Default visibility for a new account, based on the household's chosen way of handling money. */
export function defaultVisibility(style: string): Visibility {
  switch (style) {
    case "shared": return "shared_details";
    case "partly_shared": return "totals_only";
    case "mostly_separate":
    case "shared_goals_private_accounts": return "private";
    default: return "private";
  }
}

export function listMembers(ctx: Ctx) {
  return db().prepare(
    "SELECT m.id, m.display_name, m.role, m.color, m.user_id, u.email FROM members m LEFT JOIN users u ON u.id = m.user_id WHERE m.household_id = ? ORDER BY m.created_at",
  ).all(ctx.household.id) as { id: string; display_name: string; role: Role; color: string; user_id: string | null; email: string | null }[];
}

export function updateHouseholdSettings(ctx: Ctx, s: Partial<HouseholdInput>) {
  if (ctx.role !== "owner") throw new Error("Only the household owner can change these settings.");
  const h = ctx.household;
  db().prepare("UPDATE households SET name=?, sharing_style=?, time_zone=?, locale=? WHERE id=?")
    .run(s.name?.trim() || h.name, s.sharingStyle || h.sharing_style, s.timeZone || h.time_zone, s.locale || h.locale, h.id);
  audit({ householdId: h.id, userId: ctx.userId, action: "household.settings_changed", targetType: "household", targetId: h.id });
}

export function addManagedMember(ctx: Ctx, name: string, role: Role) {
  if (ctx.role !== "owner" && ctx.role !== "adult") throw new Error("Only adults can add family members.");
  if (role === "owner") throw new Error("There can be only one owner.");
  const count = (db().prepare("SELECT COUNT(*) c FROM members WHERE household_id=?").get(ctx.household.id) as { c: number }).c;
  const id = newId();
  db().prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,NULL,?,?,?,?)")
    .run(id, ctx.household.id, name.trim(), role, COLORS[count % COLORS.length], nowIso());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "member.added", targetType: "member", targetId: id, detail: `role ${role}` });
  return id;
}

export function changeMemberRole(ctx: Ctx, memberId: string, role: Role) {
  if (ctx.role !== "owner") throw new Error("Only the household owner can change roles.");
  if (role === "owner") throw new Error("Ownership cannot be reassigned here.");
  const m = db().prepare("SELECT role FROM members WHERE id=? AND household_id=?").get(memberId, ctx.household.id) as { role: Role } | undefined;
  if (!m) throw new Error("That member is not in your household.");
  if (m.role === "owner") throw new Error("The owner's role cannot be changed.");
  db().prepare("UPDATE members SET role=? WHERE id=?").run(role, memberId);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "member.role_changed", targetType: "member", targetId: memberId, detail: `now ${role}` });
}

export function removeMember(ctx: Ctx, memberId: string) {
  if (ctx.role !== "owner") throw new Error("Only the household owner can remove members.");
  const m = db().prepare("SELECT role FROM members WHERE id=? AND household_id=?").get(memberId, ctx.household.id) as { role: Role } | undefined;
  if (!m) throw new Error("That member is not in your household.");
  if (m.role === "owner") throw new Error("The owner cannot be removed.");
  const accounts = (db().prepare("SELECT COUNT(*) c FROM accounts WHERE owner_member_id=?").get(memberId) as { c: number }).c;
  if (accounts > 0) throw new Error("This person still owns accounts. Move or delete those accounts first, so nothing is lost by accident.");
  db().prepare("DELETE FROM members WHERE id=?").run(memberId);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "member.removed", targetType: "member", targetId: memberId });
}

export function createInvite(ctx: Ctx, name: string, role: Exclude<Role, "owner">) {
  if (ctx.role !== "owner" && ctx.role !== "adult") throw new Error("Only adults can invite people.");
  const token = crypto.randomBytes(24).toString("base64url");
  const id = newId();
  db().prepare("INSERT INTO invitations(id,household_id,token_hash,role,invited_name,invited_by,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?)")
    .run(id, ctx.household.id, hashToken(token), role, name.trim(), ctx.memberId, new Date(Date.now() + 7 * 86400_000).toISOString(), nowIso());
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "invite.created", targetType: "invitation", targetId: id, detail: `role ${role}` });
  return { id, token };
}
export function revokeInvite(ctx: Ctx, id: string) {
  if (ctx.role !== "owner" && ctx.role !== "adult") throw new Error("Only adults can manage invitations.");
  db().prepare("UPDATE invitations SET revoked_at=? WHERE id=? AND household_id=? AND accepted_at IS NULL").run(nowIso(), id, ctx.household.id);
  audit({ householdId: ctx.household.id, userId: ctx.userId, action: "invite.revoked", targetType: "invitation", targetId: id });
}
export function pendingInvites(ctx: Ctx) {
  return db().prepare(
    "SELECT id, invited_name, role, expires_at FROM invitations WHERE household_id=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC",
  ).all(ctx.household.id, nowIso()) as { id: string; invited_name: string; role: Role; expires_at: string }[];
}
export function inviteByToken(token: string) {
  return db().prepare(
    "SELECT i.id, i.role, i.invited_name, h.name household_name, h.id household_id FROM invitations i JOIN households h ON h.id=i.household_id WHERE i.token_hash=? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > ?",
  ).get(hashToken(token), nowIso()) as { id: string; role: Role; invited_name: string; household_name: string; household_id: string } | undefined;
}
export function acceptInvite(userId: string, userName: string, token: string) {
  const inv = inviteByToken(token);
  if (!inv) throw new Error("This invitation has expired or was cancelled. Ask for a new link.");
  const d = db();
  const existing = d.prepare("SELECT 1 FROM members WHERE user_id=?").get(userId);
  if (existing) throw new Error("You already belong to a household. One account can join one household for now.");
  return tx(d, () => {
    const count = (d.prepare("SELECT COUNT(*) c FROM members WHERE household_id=?").get(inv.household_id) as { c: number }).c;
    const mid = newId();
    d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,?,?,?,?,?)")
      .run(mid, inv.household_id, userId, userName, inv.role, COLORS[count % COLORS.length], nowIso());
    d.prepare("UPDATE invitations SET accepted_at=? WHERE id=?").run(nowIso(), inv.id);
    audit({ householdId: inv.household_id, userId, action: "invite.accepted", targetType: "member", targetId: mid });
    return mid;
  });
}
