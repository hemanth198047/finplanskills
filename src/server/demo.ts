import { db, newId, nowIso, tx } from "./db.ts";
import { createHousehold } from "./households.ts";
import { addDays, todayIn, periodFor, shiftPeriod } from "@/domain/dates";
import type { Ctx } from "./context.ts";

/**
 * Creates a clearly FICTIONAL household ("Demo family") for the signed-in person to explore.
 * All names, amounts and merchants are invented. The household is flagged is_demo and labelled in the UI.
 */
export function createDemoHousehold(userId: string, userName: string) {
  const { householdId, memberId } = createHousehold(
    userId, userName,
    { name: "Demo family (fictional)", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", sharingStyle: "partly_shared" },
    { isDemo: true },
  );
  const d = db();
  const now = nowIso();
  const today = todayIn("Asia/Kolkata");
  const cat = (name: string) => (d.prepare("SELECT id FROM categories WHERE household_id=? AND name=?").get(householdId, name) as { id: string }).id;
  const addMember = (name: string, role: string, color: string) => {
    const id = newId();
    d.prepare("INSERT INTO members(id,household_id,user_id,display_name,role,color,created_at) VALUES (?,?,NULL,?,?,?,?)").run(id, householdId, name, role, color, now);
    return id;
  };
  const partner = addMember("Asha (demo)", "adult", "#FF6B57");
  const teen = addMember("Kabir (demo)", "teen", "#7C5CFC");

  const acct = (owner: string, name: string, kind: string, opening: number, vis: string) => {
    const id = newId();
    d.prepare("INSERT INTO accounts(id,household_id,owner_member_id,name,kind,currency,opening_balance_minor,opening_date,visibility,balance_confirmed_at,created_at) VALUES (?,?,?,?,?,'INR',?,?,?,?,?)")
      .run(id, householdId, owner, name, kind, opening, addDays(today, -90), vis, now, now);
    return id;
  };
  const joint = acct(memberId, "Household bank account", "bank", 8500000, "shared_details");
  const cash = acct(memberId, "Wallet cash", "cash", 1200000, "shared_details");
  const card = acct(memberId, "Everyday credit card", "card", -1800000, "totals_only");
  const savings = acct(memberId, "Rainy-day savings", "deposit", 20000000, "shared_details");
  const ashaAcct = acct(partner, "Asha's personal account", "bank", 3200000, "private");
  acct(teen, "Kabir's pocket money", "cash", 120000, "shared_details");

  const ins = d.prepare(
    `INSERT INTO transactions(id,household_id,account_id,payer_member_id,kind,amount_minor,currency,date,description,category_id,scope,transfer_group_id,source,verification,created_by,created_at,updated_at)
     VALUES (?,?,?,?,?,?,'INR',?,?,?,?,?,'user_entered','confirmed',?,?,?)`,
  );
  const t = (account: string, payer: string, kind: string, amt: number, daysAgo: number, desc: string, category: string | null, scope = "shared") =>
    ins.run(newId(), householdId, account, payer, kind, amt, addDays(today, -daysAgo), desc, category ? cat(category) : null, scope, null, memberId, now, now);

  tx(d, () => {
    // Three months of invented history, so month-on-month views have something to compare.
    for (const m of [0, 1, 2]) {
      const base = m === 0 ? Math.min(Number(today.slice(8)) - 1, 27) : 30 * m + 2;
      const o = (n: number) => Math.max(base - n, 0) + (m === 0 ? 0 : 0);
      t(joint, memberId, "income", 9500000, o(0) + (m === 0 ? 0 : 0), "Salary (demo)", "Salary", "personal");
      t(joint, partner, "income", 4200000, o(0), "Asha's pay (demo)", "Salary", "personal");
      t(joint, memberId, "expense", -2800000, o(1), "Rent (demo)", "Rent or home loan");
      t(joint, memberId, "expense", -184000, o(3), "Electricity (demo)", "Utilities");
      t(joint, memberId, "expense", -99900, o(4), "Broadband (demo)", "Phone and internet");
      t(cash, memberId, "expense", -96000 - m * 7000, o(5), "Vegetables and fruit (demo)", "Groceries");
      t(joint, partner, "expense", -742000 + m * 31000, o(6), "Supermarket (demo)", "Groceries");
      t(card, memberId, "expense", -215000, o(7), "Family dinner (demo)", "Eating out");
      t(joint, memberId, "expense", -380000, o(8), "School fees instalment (demo)", "School and learning");
      t(cash, partner, "expense", -45000, o(9), "Auto rickshaw rides (demo)", "Transport");
      t(joint, partner, "expense", -129900, o(10), "Streaming and apps (demo)", "Fun and hobbies");
    }
    t(cash, memberId, "expense", -32000, 1, "Snacks (demo)", null);
    t(joint, memberId, "expense", -250000, 2, "Pharmacy (demo)", "Health");
    t(joint, memberId, "expense", -250000, 2, "Pharmacy (demo)", null); // looks like an accidental double entry
    t(ashaAcct, partner, "expense", -180000, 3, "Books (demo, private)", "Shopping", "personal");
    // One genuine own-account transfer, so the "transfers are not spending" rule is visible.
    const g = newId();
    ins.run(newId(), householdId, joint, memberId, "transfer", -1500000, addDays(today, -5), "Transfer to Rainy-day savings", null, "personal", g, memberId, now, now);
    ins.run(newId(), householdId, savings, memberId, "transfer", 1500000, addDays(today, -5), "Transfer from Household bank account", null, "personal", g, memberId, now, now);
  });
  // A few invented recurring bills so the Bills pages have something to show. Dates are relative to today.
  const day = (n: number) => addDays(today, n);
  const bill = d.prepare(
    `INSERT INTO bills(id,household_id,created_by,name,kind,amount_minor,amount_is_estimate,currency,category_id,account_id,frequency,start_date,end_date,remind_days,visibility,direction,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,'INR',?,?,?,?,?,?,'household',?,?,?)`,
  );
  bill.run(newId(), householdId, memberId, "Rent (demo)", "rent", 2800000, 0, cat("Rent or home loan"), joint, "monthly", day(-40), null, 3, 'out', now, now);
  bill.run(newId(), householdId, memberId, "Electricity (demo)", "bill", 184000, 1, cat("Utilities"), joint, "monthly", day(-2), null, 3, 'out', now, now);
  bill.run(newId(), householdId, memberId, "Car loan EMI (demo)", "emi", 1250000, 0, null, joint, "monthly", day(6), day(6 + 30 * 17), 5, 'out', now, now);
  bill.run(newId(), householdId, memberId, "Streaming and apps (demo)", "subscription", 129900, 0, cat("Fun and hobbies"), joint, "monthly", day(11), null, 2, 'out', now, now);
  bill.run(newId(), householdId, memberId, "Salary (demo)", "other", 9500000, 0, cat("Salary"), joint, "monthly", day(-18), null, 2, "in", now, now);
  return { householdId, memberId };
}

export function hasDemoOnly(ctx: Ctx) { return ctx.household.is_demo === 1; }
