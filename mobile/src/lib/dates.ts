const p2 = (n: number) => String(n).padStart(2, "0");
/** Today's date as the server's household would write it, from the server's own `today` when known, else the phone's clock. */
export const phoneToday = (): string => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const isISODate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().startsWith(s);
export function friendlyDate(iso: string, today: string): string {
  if (iso === today) return "Today";
  const d = new Date(iso + "T00:00:00Z"), t = new Date(today + "T00:00:00Z");
  if (Math.round((t.getTime() - d.getTime()) / 86400000) === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: d.getUTCFullYear() === t.getUTCFullYear() ? undefined : "numeric", timeZone: "UTC" });
}
