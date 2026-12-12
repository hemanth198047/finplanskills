import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db.ts";
import { userForSession } from "./auth.ts";
import type { Role } from "@/domain/types";

export const SESSION_COOKIE = "fp_session";

export interface Household { id: string; name: string; currency: string; locale: string; time_zone: string; sharing_style: string; is_demo: number }
export interface Ctx {
  userId: string; userName: string; email: string;
  memberId: string; role: Role;
  household: Household;
}

export async function currentUser() {
  const jar = await cookies();
  return userForSession(jar.get(SESSION_COOKIE)?.value);
}

export function contextForUser(user: { id: string; display_name: string; email: string }): Ctx | null {
  const m = db().prepare(
    "SELECT m.id member_id, m.role, h.* FROM members m JOIN households h ON h.id = m.household_id WHERE m.user_id = ? ORDER BY m.created_at LIMIT 1",
  ).get(user.id) as any;
  if (!m) return null;
  const { member_id, role, ...h } = m;
  return { userId: user.id, userName: user.display_name, email: user.email, memberId: member_id, role, household: h as Household };
}

/** For pages and actions that need a signed-in person who has a household. Redirects otherwise. */
export async function requireCtx(): Promise<Ctx> {
  const user = await currentUser();
  if (!user) redirect("/login");
  const ctx = contextForUser(user);
  if (!ctx) redirect("/onboarding");
  return ctx;
}
export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
export const canManageHousehold = (role: Role) => role === "owner" || role === "adult";
