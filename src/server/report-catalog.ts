import { db } from "./db.ts";
import { listAccounts } from "./accounts.ts";
import { listTransactions, type TxView } from "./transactions.ts";
import { buildReport } from "./reports.ts";
import { netWorth, snapshots } from "./networth.ts";
import { budgetMonth } from "./budgets.ts";
import { listDebts } from "./debts.ts";
import { listGoals } from "./goals.ts";
import { listBills, occurrences } from "./bills.ts";
import { summarizeFlow, type FlowTx } from "@/domain/cashflow";
import { addDays, daysBetween } from "@/domain/dates";
import { monthOf, monthStart, monthEnd, shiftMonth } from "@/domain/budget";
import { atLeast } from "@/domain/visibility";
import { formatMoney, currencyExponent, minorToMajor } from "@/domain/money";
import { detectRecurring, merchantKey, monthlyEquivalent, weekdayOf, WEEKDAYS, median } from "@/domain/report-calc";
import { FREQUENCY_LABEL } from "@/domain/recurrence";
import type { Ctx } from "./context.ts";
import type { Col, Group, ReportDef, ReportParams, ReportResult, Table } from "./report-types.ts";

const C = {
  text: (key: string, label: string): Col => ({ key, label, kind: "text" }), money: (key: string, label: string): Col => ({ key, label, kind: "money" }),
  pct: (key: string, label: string): Col => ({ key, label, kind: "percent" }), count: (key: string, label: string): Col => ({ key, label, kind: "count" }), date: (key: string, label: string): Col => ({ key, label, kind: "date" }),
};
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
const MAX_ROWS = 500;

/** Entries this person may see in detail, in the household currency, without own-account transfers or loans between people. */
function entries(ctx: Ctx, p: ReportParams, range?: { start: string; end: string }): TxView[] {
  const cur = ctx.household.currency;
  return listTransactions(ctx, { start: range?.start ?? p.period.start, end: range?.end ?? p.period.end, accountId: p.accountId, categoryId: p.categoryId, limit: 200000 }).filter((t) => t.currency === cur);
}
const flowTx = (t: TxView): FlowTx => ({ amount_minor: t.amount_minor, kind: t.kind, date: t.date, currency: t.currency, category_id: t.category_id });
const spend = (t: TxView) => (t.kind === "expense" ? -t.amount_minor : t.kind === "refund" ? -Math.abs(t.amount_minor) : 0);
const isSpend = (t: TxView) => t.kind === "expense" || t.kind === "refund";
const months = (p: ReportParams) => { const out: string[] = []; for (let m = monthOf(p.period.start); m <= monthOf(p.period.end) && out.length < 36; m = shiftMonth(m, 1)) out.push(m); return out; };
const catName = (t: TxView) => t.category_name ?? "No category yet";

function base(ctx: Ctx, id: string, title: string, about: string, p: ReportParams | null, notes: string[] = []): ReportResult {
  return { id, title, about, currency: ctx.household.currency, periodLabel: p ? `${p.period.start} to ${p.period.end}` : null, figures: [], tables: [], notes: [...notes, "Built from entries you can see in detail. Moving money between your own accounts is not counted as income or spending."] };
}
const T = (title: string, columns: Col[], rows: Table["rows"], note?: string): Table => ({ title, columns, rows: rows.slice(0, MAX_ROWS), note: rows.length > MAX_ROWS ? `Showing the first ${MAX_ROWS} of ${rows.length} rows.` : note });

const DEFS: ReportDef[] = [
  { id: "income-statement", group: "Overview", title: "Money in and out, month by month", blurb: "Income, spending, what was left and the share saved, for each month.", usesPeriod: true, run(ctx, p) {
    const r = buildReport(ctx, p.period), out = base(ctx, "income-statement", "Money in and out, month by month", "Totals include accounts shared with you as totals only.", p);
    out.figures = [{ label: "Money in", kind: "money", value: r.totals.inMinor }, { label: "Money out", kind: "money", value: r.totals.outMinor }, { label: "Left over", kind: "money", value: r.totals.netMinor }, { label: "Share of income left over", kind: "percent", value: r.leftOverPercent }];
    out.tables = [T("By month", [C.text("month", "Month"), C.money("in", "Money in"), C.money("out", "Money out"), C.money("net", "Net"), C.pct("rate", "Left over")], r.months.map((m) => ({ month: m.month, in: m.inMinor, out: m.outMinor, net: m.netMinor, rate: pct(m.netMinor, m.inMinor) })))];
    if (r.mixedCurrency) out.notes.push("Accounts in other currencies are left out."); return out; } },

  { id: "spending-by-category", group: "Spending", title: "Spending by category", blurb: "Where the money went, with each category's share and change from the period before.", usesPeriod: true, filters: ["account"], run(ctx, p) {
    const cur = entries(ctx, p);
    const days = daysBetween(p.period.start, p.period.end) + 1, prev = entries(ctx, p, { start: addDays(p.period.start, -days), end: addDays(p.period.start, -1) });
    const sum = (list: TxView[]) => { const m = new Map<string, { n: number; c: number }>(); for (const t of list.filter(isSpend)) { const k = catName(t), e = m.get(k) ?? { n: 0, c: 0 }; e.n += spend(t); e.c += t.kind === "expense" ? 1 : 0; m.set(k, e); } return m; };
    const a = sum(cur), b = sum(prev), total = [...a.values()].reduce((s, x) => s + x.n, 0), out = base(ctx, "spending-by-category", "Spending by category", "Refunds reduce the category they belong to. The change compares with the same number of days just before.", p);
    out.figures = [{ label: "Total spending", kind: "money", value: total }, { label: "Categories used", kind: "count", value: a.size }];
    out.tables = [T("Categories", [C.text("cat", "Category"), C.money("amount", "Spent"), C.pct("share", "Share"), C.count("count", "Entries"), C.money("avg", "Average entry"), C.money("prev", "Period before"), C.money("chg", "Change")],
      [...a.entries()].sort((x, y) => y[1].n - x[1].n).map(([k, v]) => ({ cat: k, amount: v.n, share: pct(v.n, total), count: v.c, avg: v.c ? Math.round(v.n / v.c) : null, prev: b.get(k)?.n ?? 0, chg: v.n - (b.get(k)?.n ?? 0) })))]; return out; } },

  { id: "category-trends", group: "Spending", title: "Category trends by month", blurb: "The ten biggest categories, month by month, so you can see what is growing.", usesPeriod: true, run(ctx, p) {
    const list = entries(ctx, p).filter(isSpend), ms = months(p), tot = new Map<string, number>();
    for (const t of list) tot.set(catName(t), (tot.get(catName(t)) ?? 0) + spend(t));
    const top = [...tot.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k]) => k), out = base(ctx, "category-trends", "Category trends by month", "Spending in your ten biggest categories, for each month.", p);
    const cols = [C.text("cat", "Category"), ...ms.map((m) => C.money(m, m)), C.money("total", "Total")];
    out.tables = [T("Months across", cols, top.map((k) => { const row: Record<string, string | number | null> = { cat: k, total: tot.get(k)! }; for (const m of ms) row[m] = list.filter((t) => catName(t) === k && t.date >= monthStart(m) && t.date <= monthEnd(m)).reduce((s, t) => s + spend(t), 0); return row; }))];
    if (ms.length > 12) out.notes.push("Long periods have many columns. Choose a shorter period for an easier read."); return out; } },

  { id: "top-payees", group: "Spending", title: "Where you spend most often", blurb: "Merchants and payees ranked by total spent, with how many times and the average.", usesPeriod: true, filters: ["account", "category"], run(ctx, p) {
    const m = new Map<string, { n: number; c: number; last: string }>();
    for (const t of entries(ctx, p).filter((x) => x.kind === "expense")) { const k = merchantKey(t.description), e = m.get(k) ?? { n: 0, c: 0, last: "" }; e.n += -t.amount_minor; e.c++; if (t.date > e.last) e.last = t.date; m.set(k, e); }
    const out = base(ctx, "top-payees", "Where you spend most often", "Payees are guessed from the description text, so one shop can appear under two spellings.", p);
    out.tables = [T("Payees", [C.text("payee", "Payee"), C.money("total", "Total spent"), C.count("count", "Times"), C.money("avg", "Average"), C.date("last", "Last paid")], [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 100).map(([k, v]) => ({ payee: k, total: v.n, count: v.c, avg: Math.round(v.n / v.c), last: v.last })))]; return out; } },

  { id: "largest-entries", group: "Spending", title: "Largest payments and receipts", blurb: "The 25 biggest payments and 10 biggest amounts received.", usesPeriod: true, filters: ["account", "category"], run(ctx, p) {
    const list = entries(ctx, p), out = base(ctx, "largest-entries", "Largest payments and receipts", "Single entries, biggest first.", p);
    const row = (t: TxView) => ({ date: t.date, what: t.description || "No description", cat: catName(t), acct: t.account_name, amount: Math.abs(t.amount_minor) });
    const cols = [C.date("date", "Date"), C.text("what", "Description"), C.text("cat", "Category"), C.text("acct", "Account"), C.money("amount", "Amount")];
    out.tables = [T("Largest payments", cols, list.filter((t) => t.kind === "expense").sort((a, b) => a.amount_minor - b.amount_minor).slice(0, 25).map(row)), T("Largest receipts", cols, list.filter((t) => t.kind === "income").sort((a, b) => b.amount_minor - a.amount_minor).slice(0, 10).map(row))]; return out; } },

  { id: "weekday-pattern", group: "Spending", title: "Spending by day of the week", blurb: "Which days you spend most, and weekdays against weekends.", usesPeriod: true, filters: ["account", "category"], run(ctx, p) {
    const list = entries(ctx, p).filter(isSpend), by = WEEKDAYS.map(() => ({ n: 0, c: 0 }));
    for (const t of list) { const d = weekdayOf(t.date); by[d].n += spend(t); by[d].c += t.kind === "expense" ? 1 : 0; }
    const total = by.reduce((s, x) => s + x.n, 0), wk = by.slice(1, 6).reduce((s, x) => s + x.n, 0), we = by[0].n + by[6].n, out = base(ctx, "weekday-pattern", "Spending by day of the week", "Totals add up all matching days in the period, so a period with five Fridays counts five.", p);
    out.figures = [{ label: "Weekdays (Mon to Fri)", kind: "money", value: wk }, { label: "Weekends", kind: "money", value: we }];
    out.tables = [T("By day", [C.text("day", "Day"), C.money("total", "Spent"), C.pct("share", "Share"), C.count("count", "Entries")], [1, 2, 3, 4, 5, 6, 0].map((d) => ({ day: WEEKDAYS[d], total: by[d].n, share: pct(by[d].n, total), count: by[d].c })))]; return out; } },

  { id: "spending-by-person", group: "Spending", title: "Spending by person and by shared or personal", blurb: "Who paid, and how much of it was shared household spending.", usesPeriod: true, filters: ["account"], run(ctx, p) {
    const list = entries(ctx, p).filter((t) => t.kind === "expense"), who = new Map<string, number>(), sc = { shared: 0, personal: 0 };
    for (const t of list) { who.set(t.payer_name ?? "Not recorded", (who.get(t.payer_name ?? "Not recorded") ?? 0) - t.amount_minor); sc[t.scope] += -t.amount_minor; }
    const total = sc.shared + sc.personal, out = base(ctx, "spending-by-person", "Spending by person and by shared or personal", "Based on who is recorded as the payer on each entry.", p);
    out.figures = [{ label: "Shared spending", kind: "money", value: sc.shared }, { label: "Personal spending", kind: "money", value: sc.personal }];
    out.tables = [T("Who paid", [C.text("who", "Person"), C.money("total", "Paid"), C.pct("share", "Share")], [...who.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ who: k, total: v, share: pct(v, total) })))]; return out; } },

  { id: "income-sources", group: "Money in", title: "Income sources", blurb: "Where money came from, grouped by who paid it, with how often.", usesPeriod: true, filters: ["account"], run(ctx, p) {
    const m = new Map<string, { n: number; c: number; last: string }>();
    for (const t of entries(ctx, p).filter((x) => x.kind === "income")) { const k = merchantKey(t.description), e = m.get(k) ?? { n: 0, c: 0, last: "" }; e.n += t.amount_minor; e.c++; if (t.date > e.last) e.last = t.date; m.set(k, e); }
    const total = [...m.values()].reduce((s, x) => s + x.n, 0), out = base(ctx, "income-sources", "Income sources", "Sources are guessed from the description text.", p);
    out.figures = [{ label: "Total received", kind: "money", value: total }];
    out.tables = [T("Sources", [C.text("src", "Source"), C.money("total", "Received"), C.pct("share", "Share"), C.count("count", "Times"), C.date("last", "Last received")], [...m.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, v]) => ({ src: k, total: v.n, share: pct(v.n, total), count: v.c, last: v.last })))]; return out; } },

  { id: "savings-rate", group: "Money in", title: "Savings rate by month", blurb: "The share of income left over each month, with the best and weakest months.", usesPeriod: true, run(ctx, p) {
    const r = buildReport(ctx, p.period), rated = r.months.filter((m) => m.inMinor > 0).map((m) => ({ ...m, rate: Math.round((m.netMinor / m.inMinor) * 100) })), out = base(ctx, "savings-rate", "Savings rate by month", "Left over = money in minus money out, as a share of money in. A negative share means spending was more than came in.", p);
    out.figures = [{ label: "Overall", kind: "percent", value: r.leftOverPercent }, { label: "Best month", kind: "text", value: rated.length ? `${[...rated].sort((a, b) => b.rate - a.rate)[0].month} (${[...rated].sort((a, b) => b.rate - a.rate)[0].rate}%)` : "-" }, { label: "Weakest month", kind: "text", value: rated.length ? `${[...rated].sort((a, b) => a.rate - b.rate)[0].month} (${[...rated].sort((a, b) => a.rate - b.rate)[0].rate}%)` : "-" }];
    out.tables = [T("By month", [C.text("month", "Month"), C.money("in", "Money in"), C.money("net", "Left over"), C.pct("rate", "Share left over")], r.months.map((m) => ({ month: m.month, in: m.inMinor, net: m.netMinor, rate: pct(m.netMinor, m.inMinor) })))]; return out; } },

  { id: "account-activity", group: "Accounts and wealth", title: "Account activity", blurb: "For each account: balance at the start, money in, money out and balance at the end.", usesPeriod: true, run(ctx, p) {
    const out = base(ctx, "account-activity", "Account activity", "Accounts shared with you as totals only show a closing balance and nothing else.", p), rows: Table["rows"] = [];
    for (const a of listAccounts(ctx).filter((x) => x.currency === ctx.household.currency && !x.simulated)) {
      if (!atLeast(a.level, "details") || a.redacted) { rows.push({ acct: "Another member's account", open: null, in: null, out: null, close: a.balance_minor }); continue; }
      const r = db().prepare("SELECT COALESCE(SUM(CASE WHEN date<? THEN amount_minor END),0) before, COALESCE(SUM(CASE WHEN date BETWEEN ? AND ? AND amount_minor>0 THEN amount_minor END),0) inn, COALESCE(SUM(CASE WHEN date BETWEEN ? AND ? AND amount_minor<0 THEN amount_minor END),0) outt, COALESCE(SUM(CASE WHEN date<=? THEN amount_minor END),0) upto FROM transactions WHERE account_id=?").get(p.period.start, p.period.start, p.period.end, p.period.start, p.period.end, p.period.end, a.id) as { before: number; inn: number; outt: number; upto: number };
      rows.push({ acct: a.name, open: a.opening_balance_minor + r.before, in: r.inn, out: -r.outt, close: a.opening_balance_minor + r.upto });
    }
    out.tables = [T("Accounts", [C.text("acct", "Account"), C.money("open", "Start"), C.money("in", "Money in"), C.money("out", "Money out"), C.money("close", "End")], rows, "Money in and out here include transfers between your own accounts, because they do move money between accounts.")]; return out; } },

  { id: "balances", group: "Accounts and wealth", title: "Account balances and how reliable they are", blurb: "Every balance with its source and when it was last confirmed.", usesPeriod: false, run(ctx, p) {
    const out = base(ctx, "balances", "Account balances and how reliable they are", "Entered means worked out from what you typed. Imported means it came from a statement or connection.", null), today = p.today;
    out.tables = [T("Accounts", [C.text("acct", "Account"), C.text("kind", "Type"), C.money("bal", "Balance"), C.text("cur", "Currency"), C.text("src", "Source"), C.date("conf", "Last confirmed"), C.count("age", "Days since confirmed")],
      listAccounts(ctx).filter((a) => !a.simulated).map((a) => ({ acct: a.name, kind: a.kind, bal: a.balance_minor, cur: a.currency, src: a.source === "imported" ? "Imported" : "Entered", conf: a.balance_confirmed_at?.slice(0, 10) ?? null, age: a.balance_confirmed_at ? daysBetween(a.balance_confirmed_at.slice(0, 10), today) : null })))];
    out.figures = [{ label: "Accounts", kind: "count", value: out.tables[0].rows.length }]; return out; } },

  { id: "net-worth", group: "Accounts and wealth", title: "Net worth statement", blurb: "What you own and what you owe, with a history of saved snapshots.", usesPeriod: false, run(ctx, p) {
    const nw = netWorth(ctx, p.today), out = base(ctx, "net-worth", "Net worth statement", "Loans you typed in are not double counted when linked to an account. Other currencies are left out.", null);
    out.figures = [{ label: "Assets", kind: "money", value: nw.assetsMinor }, { label: "Liabilities", kind: "money", value: nw.liabilitiesMinor }, { label: "Net worth", kind: "money", value: nw.netMinor }];
    out.tables = [T("Assets", [C.text("n", "Item"), C.text("k", "Type"), C.money("m", "Value")], nw.assets.filter((x) => !x.simulated).map((x) => ({ n: x.name, k: x.kind, m: x.minor }))), T("Liabilities", [C.text("n", "Item"), C.text("k", "Type"), C.money("m", "Owed")], nw.liabilities.filter((x) => !x.simulated).map((x) => ({ n: x.name, k: x.kind, m: Math.abs(x.minor) }))),
      T("Saved snapshots", [C.date("d", "Date"), C.money("a", "Assets"), C.money("l", "Liabilities"), C.money("n", "Net")], snapshots(ctx).map((s: { date: string; assets_minor: number; liabilities_minor: number }) => ({ d: s.date, a: s.assets_minor, l: s.liabilities_minor, n: s.assets_minor - s.liabilities_minor })))]; return out; } },

  { id: "budget-vs-actual", group: "Plans and commitments", title: "Budget against actual", blurb: "For each budgeted category: what you planned, what you spent and what is left.", usesPeriod: true, run(ctx, p) {
    const ms = months(p).slice(-12), agg = new Map<string, { name: string; b: number; s: number; over: number }>(), out = base(ctx, "budget-vs-actual", "Budget against actual", "Uses your budgets month by month (including any rollover). Only up to the last 12 months of the period.", p);
    for (const m of ms) for (const l of budgetMonth(ctx, m, p.today).lines) { const e = agg.get(l.categoryId) ?? { name: `${l.emoji} ${l.name}`, b: 0, s: 0, over: 0 }; e.b += l.availableMinor; e.s += l.spentMinor; if (l.state === "over") e.over++; agg.set(l.categoryId, e); }
    const rows = [...agg.values()].map((e) => ({ cat: e.name, plan: e.b, spent: e.s, left: e.b - e.s, used: pct(e.s, e.b), over: e.over }));
    out.figures = [{ label: "Planned", kind: "money", value: rows.reduce((s, r) => s + r.plan, 0) }, { label: "Spent in those categories", kind: "money", value: rows.reduce((s, r) => s + r.spent, 0) }];
    out.tables = [T("By category", [C.text("cat", "Category"), C.money("plan", "Planned"), C.money("spent", "Spent"), C.money("left", "Left"), C.pct("used", "Used"), C.count("over", "Months over")], rows.sort((a, b) => (b.used ?? 0) - (a.used ?? 0)))]; return out; } },

  { id: "debts", group: "Plans and commitments", title: "Loans and debts", blurb: "Balance, interest rate, payment and the interest each month costs you.", usesPeriod: false, run(ctx) {
    const list = listDebts(ctx), out = base(ctx, "debts", "Loans and debts", "Monthly interest is balance times yearly rate divided by 12. It is an estimate, because lenders work out interest their own way.", null);
    const rows = list.map((d) => { const int = Math.round((d.balance_minor * d.rate_bp) / 10000 / 12); return { n: d.name, k: d.kind.replace(/_/g, " "), l: d.lender, bal: d.balance_minor, rate: d.rate_bp / 100, pay: d.payment_minor, int, principal: Math.max(d.payment_minor - int, 0), asof: d.balance_as_of }; });
    out.figures = [{ label: "Total owed", kind: "money", value: rows.reduce((s, r) => s + r.bal, 0) }, { label: "Monthly payments", kind: "money", value: rows.reduce((s, r) => s + r.pay, 0) }, { label: "Estimated interest each month", kind: "money", value: rows.reduce((s, r) => s + r.int, 0) }];
    out.tables = [T("Loans", [C.text("n", "Name"), C.text("k", "Type"), C.text("l", "Lender"), C.money("bal", "Balance"), C.text("rate", "Yearly rate %"), C.money("pay", "Payment"), C.money("int", "Interest this month"), C.money("principal", "Goes to the balance"), C.date("asof", "Balance as of")], rows.map((r) => ({ ...r, rate: `${r.rate}%` })))]; return out; } },

  { id: "goals", group: "Plans and commitments", title: "Goals progress", blurb: "Each goal's saved amount, target, pace and what to set aside monthly.", usesPeriod: false, run(ctx, p) {
    const out = base(ctx, "goals", "Goals progress", "Money set aside in a goal is a marker in Hearth, not a separate bank account.", null), list = listGoals(ctx, {}, p.today);
    out.tables = [T("Goals", [C.text("n", "Goal"), C.text("k", "Type"), C.money("saved", "Saved"), C.money("target", "Target"), C.pct("pc", "Done"), C.date("date", "Target date"), C.money("need", "Needed each month")],
      list.map((g) => ({ n: g.name, k: g.kind.replace("_", " "), saved: g.saved_minor, target: g.progress?.targetMinor ?? g.target_minor, pc: g.progress?.percent ?? null, date: g.target_date, need: g.progress?.monthlyNeededMinor ?? null })))];
    out.figures = [{ label: "Goals", kind: "count", value: list.length }, { label: "Set aside in total", kind: "money", value: list.reduce((s, g) => s + g.saved_minor, 0) }]; return out; } },

  { id: "bills-subscriptions", group: "Plans and commitments", title: "Bills and subscriptions: what they cost", blurb: "Every recurring payment with its monthly and yearly cost.", usesPeriod: false, run(ctx) {
    const list = listBills(ctx).filter((b) => b.active && b.direction === "out" && b.currency === ctx.household.currency), out = base(ctx, "bills-subscriptions", "Bills and subscriptions: what they cost", "Monthly cost spreads weekly, quarterly and yearly bills evenly. Estimated amounts are marked.", null);
    const rows = list.map((b) => ({ n: b.name, k: b.kind, f: FREQUENCY_LABEL[b.frequency], amt: b.amount_minor, mo: monthlyEquivalent(b.amount_minor, b.frequency), yr: monthlyEquivalent(b.amount_minor, b.frequency) * 12, est: b.amount_is_estimate ? "Estimate" : "" })).sort((a, b) => b.mo - a.mo);
    out.figures = [{ label: "Cost per month", kind: "money", value: rows.reduce((s, r) => s + r.mo, 0) }, { label: "Cost per year", kind: "money", value: rows.reduce((s, r) => s + r.yr, 0) }];
    out.tables = [T("Recurring payments", [C.text("n", "Name"), C.text("k", "Type"), C.text("f", "How often"), C.money("amt", "Each time"), C.money("mo", "Per month"), C.money("yr", "Per year"), C.text("est", "Note")], rows)]; return out; } },

  { id: "upcoming-bills", group: "Plans and commitments", title: "Bills due in the next 90 days", blurb: "Every bill and expected payment coming up, with running total.", usesPeriod: false, run(ctx, p) {
    const occ = occurrences(ctx, p.today, addDays(p.today, 90), p.today).filter((o) => o.status !== "paid" && o.status !== "skipped"), out = base(ctx, "upcoming-bills", "Bills due in the next 90 days", "Estimated amounts are marked. Money expected in (like salary) is listed as In.", null);
    out.figures = [{ label: "Due out", kind: "money", value: occ.filter((o) => o.bill.direction === "out").reduce((s, o) => s + o.amountMinor, 0) }, { label: "Expected in", kind: "money", value: occ.filter((o) => o.bill.direction === "in").reduce((s, o) => s + o.amountMinor, 0) }];
    out.tables = [T("Coming up", [C.date("d", "Due"), C.text("n", "Name"), C.text("dir", "Direction"), C.money("a", "Amount"), C.text("s", "Status")], occ.map((o) => ({ d: o.dueDate, n: o.bill.name, dir: o.bill.direction === "in" ? "In" : "Out", a: o.amountMinor, s: o.status.replace(/_/g, " ") + (o.estimate ? " (estimate)" : "") })))]; return out; } },

  { id: "recurring-detected", group: "Tidy-up", title: "Payments that look like subscriptions", blurb: "Repeating payments found in your history that you may not have set up as bills.", usesPeriod: false, run(ctx, p) {
    const hist = entries(ctx, p, { start: addDays(p.today, -400), end: p.today }).filter((t) => t.kind === "expense" || t.kind === "income"), found = detectRecurring(hist.map((t) => ({ date: t.date, amountMinor: t.amount_minor, description: t.description }))), known = new Set(listBills(ctx).map((b) => merchantKey(b.name)));
    const out = base(ctx, "recurring-detected", "Payments that look like subscriptions", "A pattern in your own history: the same payee, a steady gap and a similar amount, at least three times. It is a guess, so check before cancelling anything.", null);
    out.figures = [{ label: "Look like they repeat (money out), per month", kind: "money", value: found.filter((f) => f.direction === "out").reduce((s, f) => s + f.monthlyMinor, 0) }];
    out.tables = [T("Found", [C.text("m", "Payee"), C.text("dir", "Direction"), C.text("c", "Gap"), C.count("n", "Times seen"), C.money("t", "Typical amount"), C.money("mo", "Per month"), C.date("last", "Last seen"), C.date("next", "Next expected"), C.text("b", "Already a bill?")],
      found.map((f) => ({ m: f.merchant, dir: f.direction === "in" ? "In" : "Out", c: f.cadence, n: f.count, t: f.typicalMinor, mo: f.monthlyMinor, last: f.lastDate, next: f.nextExpected, b: known.has(f.merchant) ? "Yes" : "No" })))]; return out; } },

  { id: "uncategorised", group: "Tidy-up", title: "Entries without a category", blurb: "Everything still unfiled, biggest first, so budgets and reports get more accurate.", usesPeriod: true, filters: ["account"], run(ctx, p) {
    const list = entries(ctx, p).filter((t) => (t.kind === "expense" || t.kind === "income") && !t.category_id), all = entries(ctx, p).filter((t) => t.kind === "expense" || t.kind === "income"), out = base(ctx, "uncategorised", "Entries without a category", "Auto-categorise rules can file many of these in one go.", p);
    out.figures = [{ label: "Entries without a category", kind: "count", value: list.length }, { label: "Share of all entries", kind: "percent", value: pct(list.length, all.length) }, { label: "Money out not filed", kind: "money", value: list.filter((t) => t.kind === "expense").reduce((s, t) => s - t.amount_minor, 0) }];
    out.tables = [T("To file", [C.date("d", "Date"), C.text("w", "Description"), C.text("a", "Account"), C.money("m", "Amount"), C.text("dir", "Direction")], list.sort((a, b) => Math.abs(b.amount_minor) - Math.abs(a.amount_minor)).map((t) => ({ d: t.date, w: t.description || "No description", a: t.account_name, m: Math.abs(t.amount_minor), dir: t.amount_minor < 0 ? "Out" : "In" })))]; return out; } },

  { id: "data-health", group: "Tidy-up", title: "How complete and reliable your records are", blurb: "Stale balances, unconfirmed entries, unfiled entries and quiet accounts.", usesPeriod: false, run(ctx, p) {
    const accts = listAccounts(ctx).filter((a) => !a.simulated && atLeast(a.level, "details") && !a.redacted), out = base(ctx, "data-health", "How complete and reliable your records are", "These are prompts to tidy up. A quiet account is not necessarily a problem.", null);
    const ids = accts.map((a) => a.id), rows = ids.length ? db().prepare(`SELECT account_id, MAX(date) last, SUM(CASE WHEN verification='unconfirmed' THEN 1 ELSE 0 END) unconfirmed, SUM(CASE WHEN category_id IS NULL AND kind IN ('income','expense') THEN 1 ELSE 0 END) nocat, COUNT(*) n FROM transactions WHERE account_id IN (${ids.map(() => "?").join(",")}) GROUP BY account_id`).all(...ids) as { account_id: string; last: string | null; unconfirmed: number; nocat: number; n: number }[] : [];
    const by = new Map(rows.map((r) => [r.account_id, r]));
    out.figures = [{ label: "Unconfirmed entries", kind: "count", value: rows.reduce((s, r) => s + r.unconfirmed, 0) }, { label: "Entries without a category", kind: "count", value: rows.reduce((s, r) => s + r.nocat, 0) }];
    out.tables = [T("By account", [C.text("a", "Account"), C.count("n", "Entries"), C.date("last", "Latest entry"), C.count("quiet", "Days quiet"), C.count("unc", "Unconfirmed"), C.count("nocat", "No category"), C.count("conf", "Days since balance confirmed")],
      accts.map((a) => { const r = by.get(a.id); return { a: a.name, n: r?.n ?? 0, last: r?.last ?? null, quiet: r?.last ? daysBetween(r.last, p.today) : null, unc: r?.unconfirmed ?? 0, nocat: r?.nocat ?? 0, conf: a.balance_confirmed_at ? daysBetween(a.balance_confirmed_at.slice(0, 10), p.today) : null }; }))]; return out; } },

  { id: "annual-summary", group: "Overview", title: "Yearly summary", blurb: "A whole-year view: income, spending by category and month. A record, not tax advice.", usesPeriod: true, run(ctx, p) {
    const r = buildReport(ctx, p.period), list = entries(ctx, p), out = base(ctx, "annual-summary", "Yearly summary", "Pick a year as the period. This summarises your records and is not tax advice. A tax professional can tell you what applies to you.", p);
    out.figures = [{ label: "Money in", kind: "money", value: r.totals.inMinor }, { label: "Money out", kind: "money", value: r.totals.outMinor }, { label: "Left over", kind: "money", value: r.totals.netMinor }, { label: "Average spending per month", kind: "money", value: r.months.length ? Math.round(r.totals.outMinor / r.months.length) : 0 }, { label: "Busiest month for spending", kind: "text", value: r.months.length ? [...r.months].sort((a, b) => b.outMinor - a.outMinor)[0].month : "-" }, { label: "Typical monthly spending (median)", kind: "money", value: median(r.months.map((m) => m.outMinor)) }];
    out.tables = [T("By month", [C.text("m", "Month"), C.money("in", "Money in"), C.money("out", "Money out"), C.money("net", "Net")], r.months.map((m) => ({ m: m.month, in: m.inMinor, out: m.outMinor, net: m.netMinor }))), T("Spending by category", [C.text("c", "Category"), C.money("a", "Spent"), C.pct("s", "Share")], r.categories.map((c) => ({ c: c.name, a: c.minor, s: c.sharePercent }))), T("Income by source", [C.text("s", "Source"), C.money("a", "Received")], [...list.filter((t) => t.kind === "income").reduce((m, t) => m.set(merchantKey(t.description), (m.get(merchantKey(t.description)) ?? 0) + t.amount_minor), new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]).map(([s, a]) => ({ s, a })))]; return out; } },
];

export const REPORTS: ReportDef[] = DEFS;
export const REPORT_GROUPS: Group[] = ["Overview", "Spending", "Money in", "Accounts and wealth", "Plans and commitments", "Tidy-up"];
export const reportById = (id: string) => DEFS.find((d) => d.id === id) ?? null;
export function runReport(ctx: Ctx, id: string, p: ReportParams): ReportResult { const d = reportById(id); if (!d) throw new Error("Unknown report."); return d.run(ctx, p); }

/** Plain-text version of one cell, as shown on screen and in CSV. */
export function formatCell(c: Col, v: string | number | null, ctx: Ctx): string {
  if (v === null || v === undefined) return "";
  if (c.kind === "money") return formatMoney(Number(v), ctx.household.currency, ctx.household.locale);
  if (c.kind === "percent") return `${v}%`;
  return String(v);
}
export const csvMoney = (minor: number, cur: string) => minorToMajor(minor, cur).toFixed(currencyExponent(cur));

const csvEsc = (v: string | number | null) => { let s = v === null ? "" : String(v); if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Spreadsheet-safe CSV of a whole report: figures first, then each table with its heading. Money is plain decimals. */
export function reportToCsv(r: ReportResult): string {
  const lines: string[] = [csvEsc(r.title) + (r.periodLabel ? `,${csvEsc(r.periodLabel)}` : "")];
  for (const f of r.figures) lines.push([csvEsc(f.label), csvEsc(f.kind === "money" && typeof f.value === "number" ? csvMoney(f.value, r.currency) : f.value)].join(","));
  for (const t of r.tables) {
    lines.push("", csvEsc(t.title), t.columns.map((c) => csvEsc(c.kind === "money" ? `${c.label} (${r.currency})` : c.label)).join(","));
    for (const row of t.rows) lines.push(t.columns.map((c) => { const v = row[c.key] ?? null; return csvEsc(c.kind === "money" && typeof v === "number" ? csvMoney(v, r.currency) : v); }).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}
