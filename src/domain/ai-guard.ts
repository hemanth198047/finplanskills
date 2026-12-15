// Pure helpers that keep AI text honest. The AI never does arithmetic: every number in its words must already be a number
// the report engine produced. Anything else and the words are thrown away.

const NUM = /\d[\d,]*(?:\.\d+)?/g;
const canon = (s: string): string | null => { const n = Number(s.replace(/,/g, "")); return Number.isFinite(n) ? String(n) : null; };

/** Every number that appears in these strings, in a canonical form (so "870.00", "870" and "8,70.00" style groupings all match). */
export function numbersIn(texts: string[]): Set<string> {
  const out = new Set<string>();
  for (const t of texts) for (const m of t.match(NUM) ?? []) { const c = canon(m); if (c !== null) out.add(c); }
  return out;
}

/** Numbers in `text` that are not in `allowed`. Empty means every figure the AI quoted came from the report. */
export function unknownNumbers(text: string, allowed: Set<string>): string[] {
  const bad: string[] = [];
  for (const m of text.match(NUM) ?? []) { const c = canon(m); if (c !== null && !allowed.has(c)) bad.push(m); }
  return bad;
}

/** Plain word matching, used when AI is off or cannot be reached: score each report by how many question words it shares. */
export function matchByWords(question: string, items: { id: string; text: string }[], limit = 3): string[] {
  const stop = new Set(["the", "a", "an", "my", "me", "of", "for", "to", "and", "in", "on", "show", "give", "what", "how", "much", "is", "are", "i", "did", "do", "report", "all"]);
  const words = question.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !stop.has(w));
  if (words.length === 0) return [];
  return items.map((i) => { const t = i.text.toLowerCase(); return { id: i.id, score: words.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0) }; })
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.id);
}
