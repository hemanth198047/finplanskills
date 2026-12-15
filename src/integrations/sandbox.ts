import crypto from "node:crypto";
import { addDays, daysBetween } from "@/domain/dates";
import type { ProviderAdapter, ProviderAccount, ProviderTxn } from "./types.ts";

/**
 * SIMULATED provider. Produces fictional, repeatable data so the whole connection flow can be tried and tested.
 * It talks to no bank and holds no real money or credentials. Everything it returns is fake.
 */
const HISTORY_START = "2026-06-01";
const ACCOUNTS = [
  { ext: "everyday", name: "Everyday account (simulated)", kind: "bank" as const, base: 8_500_000 },
  { ext: "rewards", name: "Rewards card (simulated)", kind: "card" as const, base: -450_000 },
];
const SHOPS = ["Corner Grocer", "Green Basket", "Metro Ride", "Chai Point", "Book Nook", "Pharmacy Plus", "Streamly Subscription"];

function rng(seed: string) {
  let a = crypto.createHash("sha256").update(seed).digest().readUInt32LE(0);
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Everything the fictional bank "knows" up to `today`. Pure and repeatable. */
function history(today: string): ProviderTxn[] {
  const out: ProviderTxn[] = [];
  const days = daysBetween(HISTORY_START, today);
  for (let i = 0; i <= days; i++) {
    const date = addDays(HISTORY_START, i);
    const recent = daysBetween(date, today) <= 1; // the last two days are still pending
    const push = (acct: string, n: number, amountMinor: number, description: string) => {
      const base = `sbx-${acct}-${date}-${n}`;
      out.push(recent
        ? { externalId: `p-${base}`, accountExternalId: acct, date, amountMinor, description, pending: true }
        : { externalId: base, accountExternalId: acct, date, amountMinor, description, pending: false, replacesExternalId: `p-${base}` });
    };
    if (date.endsWith("-01")) { push("everyday", 90, 6_000_000, "SALARY SIMULATED EMPLOYER"); push("everyday", 91, -1_800_000, "RENT SIMULATED LANDLORD"); }
    for (const a of ACCOUNTS) {
      const r = rng(`${a.ext}|${date}`);
      const n = Math.floor(r() * 3); // 0-2 purchases a day
      for (let k = 0; k < n; k++) push(a.ext, k, -Math.round((50 + r() * 1450)) * 100 / 1, SHOPS[Math.floor(r() * SHOPS.length)].toUpperCase());
    }
  }
  return out;
}

const balanceFor = (acct: (typeof ACCOUNTS)[number], today: string) =>
  acct.base + history(today).filter((t) => t.accountExternalId === acct.ext).reduce((s, t) => s + t.amountMinor, 0);

export const sandboxProvider: ProviderAdapter = {
  id: "sandbox",
  label: "Sandbox (simulated)",
  simulated: true,
  capabilities: () => ({ dataTypes: ["accounts", "balances", "transactions"], institutions: [{ id: "sandbox-bank", name: "Sandbox Bank (simulated)" }], maxDurationDays: 180 }),
  async connect({ institutionId, today }) {
    if (institutionId !== "sandbox-bank") throw new Error("Unknown institution.");
    const token = "sbx_" + crypto.randomBytes(24).toString("base64url");
    return { token, accounts: await this.listAccounts(token, today) };
  },
  async listAccounts(token, today): Promise<ProviderAccount[]> {
    if (!token.startsWith("sbx_")) throw new Error("This connection is no longer valid.");
    return ACCOUNTS.map((a) => ({ externalId: a.ext, name: a.name, kind: a.kind, currency: "INR", balanceMinor: balanceFor(a, today), balanceAsOf: today }));
  },
  async fetchTransactions(token, since, today) {
    if (!token.startsWith("sbx_")) throw new Error("This connection is no longer valid.");
    return history(today).filter((t) => t.date >= since);
  },
  async revoke() { /* nothing held anywhere */ },
};
