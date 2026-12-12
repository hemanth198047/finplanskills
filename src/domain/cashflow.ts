import type { TxKind } from "./types";

export interface FlowTx {
  amount_minor: number; // signed: money in is positive, money out is negative
  kind: TxKind;
  date: string;
  currency: string;
  category_id?: string | null;
}
export interface Flow { in_minor: number; out_minor: number; net_minor: number; count: number }

/**
 * Own-account transfers never count as income or spending.
 * Money lent / borrowed / repaid is shown separately by the caller, not as income or expense either.
 * Refunds reduce spending (they are money in that offsets an earlier expense), so they are netted against `out`.
 */
export function summarizeFlow(txs: FlowTx[]): Flow {
  let inn = 0, out = 0, count = 0;
  for (const t of txs) {
    if (t.kind === "transfer" || t.kind === "lend" || t.kind === "borrow" || t.kind === "repay") continue;
    count++;
    if (t.kind === "income") inn += Math.max(t.amount_minor, 0);
    else if (t.kind === "refund") out += -Math.abs(t.amount_minor); // negative spending
    else out += Math.abs(Math.min(t.amount_minor, 0));
  }
  out = Math.max(out, 0);
  return { in_minor: inn, out_minor: out, net_minor: inn - out, count };
}

export function spendByCategory(txs: FlowTx[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (t.kind !== "expense" && t.kind !== "refund") continue;
    const key = t.category_id ?? "uncategorised";
    const v = t.kind === "refund" ? -Math.abs(t.amount_minor) : Math.abs(t.amount_minor);
    m.set(key, (m.get(key) ?? 0) + v);
  }
  return m;
}

export function spendByDay(txs: FlowTx[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (t.kind !== "expense" && t.kind !== "refund") continue;
    const v = t.kind === "refund" ? -Math.abs(t.amount_minor) : Math.abs(t.amount_minor);
    m.set(t.date, (m.get(t.date) ?? 0) + v);
  }
  return m;
}

/** Balance of an account = opening balance + all its signed transactions (transfers included, since they move money). */
export function accountBalance(openingMinor: number, signedAmounts: number[]): number {
  return signedAmounts.reduce((a, b) => a + b, openingMinor);
}
