export type UrlResult = { ok: true; url: string; insecure: boolean } | { ok: false; reason: string };
const privateHost = (h: string) => /^(localhost|10\.0\.2\.2)$/.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith(".local");
/** The address of the person's own Hearth server. https is required; plain http is allowed only for a machine on their own network, with a warning. */
export function normalizeServerUrl(input: string): UrlResult {
  let t = input.trim(); if (!t) return { ok: false, reason: "Type the address of your Hearth server." };
  if (!/^[a-z]+:\/\//i.test(t)) t = "https://" + t;
  let u: URL; try { u = new URL(t); } catch { return { ok: false, reason: "That does not look like a web address." }; }
  if (u.username || u.password) return { ok: false, reason: "Leave the name and password out of the address. You sign in on the next screen." };
  if (u.protocol === "https:") return { ok: true, url: u.origin, insecure: false };
  if (u.protocol === "http:" && privateHost(u.hostname)) return { ok: true, url: u.origin, insecure: true };
  return { ok: false, reason: "Use an https address. Plain http is only allowed for a server on your own home network." };
}
