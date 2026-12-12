import { daysBetween } from "./dates";

export interface DupCandidate { id: string; account_id: string; amount_minor: number; date: string; description: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Same account, same amount, within 1 day, and similar (or empty) description. We warn; the person decides. */
export function findPossibleDuplicates(candidate: Omit<DupCandidate, "id">, existing: DupCandidate[]): DupCandidate[] {
  const c = norm(candidate.description);
  return existing.filter((e) => {
    if (e.account_id !== candidate.account_id || e.amount_minor !== candidate.amount_minor) return false;
    if (Math.abs(daysBetween(e.date, candidate.date)) > 1) return false;
    const d = norm(e.description);
    if (!c || !d) return true;
    return d === c || d.includes(c) || c.includes(d);
  });
}

/** Suggest (never auto-confirm) that two opposite-sign transactions on different accounts are one transfer. */
export function looksLikeTransfer(a: DupCandidate, b: DupCandidate): boolean {
  return a.account_id !== b.account_id && a.amount_minor === -b.amount_minor && a.amount_minor !== 0 && Math.abs(daysBetween(a.date, b.date)) <= 2;
}
