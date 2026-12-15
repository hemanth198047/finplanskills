/** Makes text safe to store or log: no tokens, no long digit runs (account or card numbers), no long opaque strings. */
export function redact(text: unknown): string {
  const t = text instanceof Error ? text.message : String(text ?? "");
  return t
    .replace(/\b(bearer|token|secret|password|pin|otp|cvv)\b\s*[:=]?\s*\S+/gi, "$1 [removed]")
    .replace(/\b[A-Za-z0-9_\-+/=]{24,}\b/g, "[removed]")
    .replace(/\d[\d\s-]{7,}\d/g, "[number removed]")
    .slice(0, 200);
}
