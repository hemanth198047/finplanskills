/** Money is always integer minor units + ISO currency. No floats for amounts. */

export function currencyExponent(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** Parse what a person types ("1,234.50", "₹ 1,23,456", "-40") into minor units. Returns null if unusable. */
export function parseMoney(input: string, currency: string): number | null {
  const exp = currencyExponent(currency);
  let s = input.trim().replace(/[\s ]/g, "");
  if (!s) return null;
  let negative = false;
  if (s.startsWith("-") || (s.startsWith("(") && s.endsWith(")"))) negative = true;
  s = s.replace(/[()\-+]/g, "").replace(/[^\d.,]/g, "");
  if (!s) return null;
  // The last separator is the decimal point only when 1..exp digits follow it; otherwise separators are grouping.
  const sepIdx = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  let whole = s;
  let frac = "";
  if (sepIdx >= 0) {
    const after = s.slice(sepIdx + 1);
    if (exp > 0 && after.length >= 1 && after.length <= exp) {
      whole = s.slice(0, sepIdx);
      frac = after;
    } else if (after.length !== 3) {
      return null; // e.g. "1,2345" is ambiguous, ask the person to correct it
    }
  }
  whole = whole.replace(/[.,]/g, "");
  if (!/^\d*$/.test(whole) || (whole === "" && frac === "")) return null;
  frac = frac.padEnd(exp, "0");
  const minor = Number(whole || "0") * 10 ** exp + Number(frac || "0");
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

export function minorToMajor(minor: number, currency: string): number {
  return minor / 10 ** currencyExponent(currency);
}

export function formatMoney(minor: number, currency: string, locale = "en-IN", opts: { signed?: boolean; compact?: boolean } = {}): string {
  const exp = currencyExponent(currency);
  const value = minor / 10 ** exp;
  const nf = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: opts.compact && Math.abs(value) >= 1000 ? 0 : exp,
    maximumFractionDigits: opts.compact && Math.abs(value) >= 1000 ? 0 : exp,
    signDisplay: opts.signed ? "exceptZero" : "auto",
  });
  return nf.format(value);
}

export function sum(values: number[]): number {
  let t = 0;
  for (const v of values) t += v;
  return t;
}

/** Split `total` into `parts` integer shares that add up exactly (largest remainder, stable order). */
export function allocate(total: number, weights: number[]): number[] {
  const w = weights.reduce((a, b) => a + b, 0);
  if (w <= 0) throw new Error("weights must sum to a positive number");
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((x) => (abs * x) / w);
  const floor = raw.map(Math.floor);
  let left = abs - floor.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r) })).sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const o of order) {
    if (left <= 0) break;
    floor[o.i] += 1;
    left -= 1;
  }
  return floor.map((x) => x * sign);
}
