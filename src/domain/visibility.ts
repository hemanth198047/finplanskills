import type { AccessLevel, Role, Visibility } from "./types";

const RANK: Record<AccessLevel, number> = { none: 0, totals: 1, details: 2, edit: 3, owner: 4 };
export const atLeast = (have: AccessLevel, need: AccessLevel) => RANK[have] >= RANK[need];
export const minLevel = (a: AccessLevel, b: AccessLevel): AccessLevel => (RANK[a] <= RANK[b] ? a : b);

export interface AccessInput {
  viewerMemberId: string;
  viewerRole: Role;
  ownerMemberId: string | null;
  visibility: Visibility;
  /** explicit per-member grant on this account, if any */
  grant?: "totals" | "details" | "edit" | null;
}

/**
 * The single source of truth for "what may this member see of this account?".
 * Used by every server-side read and write. Being household owner does NOT override someone's privacy.
 */
export function accessLevel(i: AccessInput): AccessLevel {
  if (i.ownerMemberId && i.ownerMemberId === i.viewerMemberId) return "owner";
  let level: AccessLevel;
  switch (i.visibility) {
    case "private": level = "none"; break;
    case "totals_only": level = "totals"; break;
    case "selected_details": level = "totals"; break;
    case "shared_details": level = "details"; break;
  }
  if (i.visibility !== "private" && i.grant) level = i.grant;
  if (i.visibility === "private" && i.grant) level = "none"; // grants never pierce "Only me"
  // Age-appropriate defaults: children and dependents see others' accounts as totals only unless someone grants more explicitly.
  if ((i.viewerRole === "child" || i.viewerRole === "dependent") && !i.grant) level = minLevel(level, "totals");
  return level;
}
