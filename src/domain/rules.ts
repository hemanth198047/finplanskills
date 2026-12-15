/** Pure rule matching and pattern suggestion. Rules are plain "contains / starts with / equals" checks, never AI guesses. */
export type MatchType = "contains" | "starts_with" | "equals";
export type RuleDirection = "any" | "in" | "out";
export interface Rule { id: string; matchType: MatchType; pattern: string; categoryId: string; direction: RuleDirection; priority: number }
export interface RuleTarget { description: string; amountMinor: number }

/** Lower case, single spaces, and punctuation that banks add between words turned into spaces. */
export const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}@.]+/gu, " ").replace(/\s+/g, " ").trim();

export function matches(rule: Pick<Rule, "matchType" | "pattern" | "direction">, t: RuleTarget): boolean {
  if (rule.direction === "in" && !(t.amountMinor > 0)) return false;
  if (rule.direction === "out" && !(t.amountMinor < 0)) return false;
  const d = normalize(t.description), p = normalize(rule.pattern);
  if (!p || !d) return false;
  switch (rule.matchType) {
    case "equals": return d === p;
    case "starts_with": return d.startsWith(p);
    case "contains": return ` ${d} `.includes(` ${p} `) || d.includes(p);
  }
}

/** First matching rule wins, lowest priority number first, then oldest order as given. */
export function firstMatch<R extends Rule>(rules: R[], t: RuleTarget): R | null {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  return sorted.find((r) => matches(r, t)) ?? null;
}

const NOISE = new Set(["upi", "dr", "cr", "neft", "imps", "rtgs", "pos", "atm", "ecs", "nach", "ach", "ref", "txn", "payment", "paid", "to", "from", "via", "by", "bank", "ltd", "pvt", "india", "the", "and", "for", "debit", "credit", "card", "purchase", "transfer", "okicici", "okhdfcbank", "oksbi", "ybl", "paytm", "apl", "axl", "ibl"]);

/** A short suggestion for "always file this under…": the first word-like token that is not a number or banking jargon. */
export function suggestPattern(description: string): string | null {
  const tokens = description.split(/[\/\-_|:;,\s]+/).map((t) => t.replace(/@.*$/, "")).filter(Boolean);
  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (/\d{3,}/.test(low) || !/^[\p{L}][\p{L}\p{N}.&']*$/u.test(low) || low.length < 3 || NOISE.has(low)) continue;
    return low;
  }
  return null;
}
