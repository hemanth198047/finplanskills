// Checks for a web address someone typed in as their AI provider. The server will call this address, so it must be a public https
// address: never the server's own machine or the network behind it.

export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".lan") || h === "metadata.google.internal") return true;
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(":")) {
    if (h === "::1" || h === "::") return true;
    const mapped = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (mapped) return isPrivateHost(mapped[1]);
    return /^f[cd]/.test(h) || /^fe[89ab]/.test(h);
  }
  return !h.includes("."); // a bare name like "intranet" is not a public address
}

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: string };
export function checkAiUrl(input: string, allowPrivate = false): UrlCheck {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return { ok: false, reason: "That is not a web address. It should start with https://" }; }
  if (u.protocol !== "https:" && !(allowPrivate && u.protocol === "http:")) return { ok: false, reason: "The address must start with https://" };
  if (u.username || u.password) return { ok: false, reason: "Do not put a name or password in the address. Use the key box." };
  if (!allowPrivate && isPrivateHost(u.hostname)) return { ok: false, reason: "That address points to a private or local machine, which this server will not call." };
  if (u.search || u.hash) return { ok: false, reason: "Leave off anything after a ? or #. Use the plain address." };
  return { ok: true, url: u.toString() };
}
