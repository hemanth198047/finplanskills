export function digitsFor(currency: string, locale: string): number {
  try { return new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; }
}
/** Amounts are whole minor units (paise, cents) all the way from the server. Dividing by a power of ten is the only arithmetic here. */
export function formatMoney(minor: number, currency: string, locale = "en-IN"): string {
  const d = digitsFor(currency, locale);
  try { return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: d, maximumFractionDigits: d }).format(minor / 10 ** d); }
  catch { return `${(minor / 10 ** d).toFixed(d)} ${currency}`; }
}
/** What the person types: "1,234.50", "₹ 99", "12". Returns a clean string for the server, or null if it is not a plain positive amount. */
export function cleanAmount(input: string): string | null {
  const t = input.replace(/[\s,₹$€£]/g, "");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(t)) return null;
  return Number(t) > 0 ? t : null;
}
