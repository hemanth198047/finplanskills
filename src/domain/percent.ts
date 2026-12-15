/** "5", "5.5", "5,5%" and "-1" become basis points (500, 550, 550, -100). Anything else is null. */
export function parsePercentBp(raw: string): number | null {
  const t = raw.replace(/[%\s]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
export const bpToPercent = (bp: number) => String(bp / 100);
