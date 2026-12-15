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

export interface TransferCandidate { id: string; account_id: string; amount_minor: number; date: string; currency: string; description: string }
export interface TransferPair { out: TransferCandidate; into: TransferCandidate; daysApart: number }

/**
 * Pairs money leaving one account with the same amount arriving in another, within `maxDays`.
 * Only unambiguous pairs are offered: if one entry could match several, it is left for the person to enter by hand
 * rather than guessed. Nothing is changed here.
 */
export function pairTransfers(items: TransferCandidate[], maxDays = 3): { pairs: TransferPair[]; ambiguous: number } {
  const outs = items.filter((t) => t.amount_minor < 0), ins = items.filter((t) => t.amount_minor > 0);
  const options = (o: TransferCandidate) => ins.filter((i) => i.account_id !== o.account_id && i.currency === o.currency && i.amount_minor === -o.amount_minor && Math.abs(daysBetween(o.date, i.date)) <= maxDays);
  const backOptions = (i: TransferCandidate) => outs.filter((o) => o.account_id !== i.account_id && o.currency === i.currency && o.amount_minor === -i.amount_minor && Math.abs(daysBetween(o.date, i.date)) <= maxDays);
  const pairs: TransferPair[] = []; let ambiguous = 0;
  for (const o of outs) {
    const opts = options(o);
    if (opts.length === 0) continue;
    if (opts.length > 1) { ambiguous++; continue; }
    const i = opts[0];
    if (backOptions(i).length > 1) { ambiguous++; continue; }
    pairs.push({ out: o, into: i, daysApart: Math.abs(daysBetween(o.date, i.date)) });
  }
  return { pairs: pairs.sort((a, b) => (a.out.date < b.out.date ? 1 : -1)), ambiguous };
}
