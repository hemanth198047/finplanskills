# Hearth: a household money companion

Track money, plan together and make steady progress as a household. Built for families, with per-account privacy, honest labelling of what is known versus estimated, and no bank scraping, ever.

> **Status: Phase 1 of 9.** Everything is entered by hand today. **No bank connection is live.** Planning, provider research and the roadmap are in [`docs/`](docs/00-audit-and-plan.md).
> Hearth is a planning and tracking tool, not a licensed financial adviser.

## What works now (Phase 1)

- Sign up / sign in (scrypt-hashed passwords, hashed server-side sessions, login throttling)
- Household with members, roles (owner, adult, teen, child, dependent), copyable invite links, and managed profiles for children without a login
- **Per-account visibility**: only me, totals only, selected people, whole household. Enforced on the server; the household owner cannot see someone's private account
- Manual accounts (cash, bank, card, deposit, loan, investment, asset), balance confirmation, archive, permanent delete
- Income, expenses, refunds, money lent/borrowed/repaid, own-account transfers (never counted as income or spending), duplicate warnings, categories, search and filters
- Home screen answering: money in, money out, where it went, balances and how current they are, things worth reviewing
- Day, week, month, quarter, half-year, year and custom periods in the household's time zone
- A clearly labelled **fictional demo family**

**Statement import (Phase 2):** upload CSV, text or Excel (.xlsx) files. Columns are detected and shown for you to confirm, the mapping is remembered per account, a running-balance check validates it, duplicates are skipped on re-upload, and every import can be undone. Files are never stored. PDF is supported with extra checks (see below). Legacy .xls is not supported.

**Connections (Phase 3):** the provider-independent layer is in place with a clearly labelled **simulated** sandbox provider only. You see and agree to a consent statement, choose a duration, and can stop at any time while keeping or deleting what was imported. Access keys are encrypted (AES-256-GCM, key from `TOKEN_ENCRYPTION_KEY`), never sent to the browser, and removed when you stop. Syncs are idempotent, keep your edits, replace pending items with posted ones, and show what the bank says next to what the app shows. Real providers (for example India's Account Aggregator) are listed as not available: they need a regulated partner and credentials this project does not have.

**Bills (Phase 4):** add rent, EMIs, subscriptions and other recurring payments once. Due dates are worked out from the schedule (a bill due on the 31st falls on the last day of shorter months). Each due date shows as overdue, due today, due soon or upcoming, with a month calendar and a calendar file (`.ics`) with reminders for your phone. When a payment appears in your accounts we *suggest* the match and show why (same amount, close date, similar words), and nothing is linked until you confirm. You can also record the payment, mark it paid without a transaction, skip it, and undo. Bills can be private to you or shared with the household. Reminders appear inside the app only: email and phone notifications are not set up.

**Budgets and forecast (Phase 5):** monthly budgets per category with optional carry-over of unspent money, a "getting close" warning level, and a rough end-of-month pace. Spending is counted with the same rules as Home (refunds reduce it, transfers are not spending) and only from accounts you can see. The forecast starts from your visible cash, bank and savings balance and adds dated bills and expected income (bills can now be money coming in, such as salary) plus everyday spending estimated from your last 90 days, leaving out payments you linked to bills so nothing is counted twice. It shows an *expected* and a *cautious* path (the cautious factors are stated on the page), explains any dip below zero in terms of the bills, spending and income involved, and has a what-if form that changes nothing. It is an estimate, not a promise.

**Goals (Phase 6):** three kinds. A *goal* has a target and an optional date. A *known expense* (sinking fund) is money put aside for something due on a date, such as school fees or insurance, and can repeat: when it is paid you record the cost, the leftover stays and the date moves to the next round. An *emergency fund* is measured in months of essential spending (your own figure, or an estimate from the last three months of essential and important categories once there are two months of history). Goals show whether you are ahead, on track or behind, how much to set aside each month, and a projected date from your last 90 days (an estimate, never a promise). The money is a *tracked amount*, not a separate bank account. Goals can be shared or private to you, and you can tie one to an account only as a label so the app warns if goals add up to more than the account holds.

**Loans and debts (Phase 7):** add home, car, personal and education loans and credit-card balances by typing in the balance, yearly rate and monthly payment from your statement. Balances are labelled as entered by you with their date, a history is kept, and a nudge appears when one is over 45 days old. Each loan shows how long it takes at the regular payment and the interest it adds. The payoff-plans page compares *regular payments only*, *highest interest first* (avalanche) and *smallest balance first* (snowball) for an extra monthly amount you choose, showing time, estimated interest and the order, with the assumptions stated (fixed rate, on-time payments, no fees or prepayment charges). A payment that cannot cover the monthly interest is flagged. All maths is deterministic (`src/domain/debt.ts`). Debts can be shared or private. Lender data is never read: no connection is involved.

**Comments, review and ideas (Phase 8):** members can comment on a transaction, goal, debt or bill, and only people who can already see that item can read or write comments on it (otherwise it behaves as not found). The monthly review looks back at money in and out, where it went against the month before, budgets, bills, goals and loan balances, all from what *you* can see, with shared household notes (what went well, what to change, one decision). The Ideas page and Home card show suggestions from fixed, documented rules (a category up 30% or more, a budget over, uncategorised transactions, a debt payment that cannot cover interest, a high-rate debt, a goal behind, an unconfirmed balance, an overdue bill). Each one lists its evidence under "Why am I seeing this?" and can be dismissed by the person it was shown to. No AI is involved. On phones a new **More** tab lists every section.

**Reports, alerts, your data, net worth and independence (Phase 9):** *Reports* show money in and out, month by month and by category, the share of income left over and the largest payments for any period, with CSV download and a print or save-as-PDF view. *Alerts* (overdue and due-soon bills, low balances and large payments at thresholds you choose, stale balances, budgets over or near, loan balances to update) are worked out when you open the app, from what you can see. Optional email reminders are described below; nothing is pushed to phones. *Your data* lets you download everything you can see (JSON) or your transactions (CSV, with spreadsheet-formula protection), see the owner's activity log (what happened and when, never details), delete your account, or delete the whole household with password and typed-name confirmation. Deletion removes every related row and is tested for that. *Net worth* adds up what you own minus what you owe from visible accounts and typed-in loans (never double counting a loan linked to an account, never mixing currencies), with a snapshot saved on days you look. *Independence scenarios* give a **range** of years under cautious, middle and optimistic assumptions you control, plus a sensitivity table, with the assumptions and limits stated. It never gives a single date.

**Lessons, languages and the installable app (Later phase):** *Learn* has six short family lessons (where money came from, needs and wants, saving for something, interest and EMIs, why prices rise, hype and bubbles). Each has a family activity and, for the history, book and article references to check yourself. Treat them as general education, and verify the references before relying on them. *Language* can be switched to English or Hindi in Your data. Hindi is a first draft that covers menus, main headings and the lesson list; lesson text and other pages stay in English, and a native speaker should review it. Hearth can be added to a phone's home screen. *Quick add* (`/quick`) works without a connection: entries wait on the device and are sent when you are back online. Each carries a random reference so syncing twice never creates a duplicate, and the server re-checks every entry as if typed in the app (edit access, valid amount and date). The service worker caches only the Quick add page and an offline notice, never `/api` or signed-in pages, and signing out clears the stored account names.

**Restore from a backup:** *Your data, Restore a backup* reads a Hearth JSON download, shows a preview of what it holds, and rebuilds accounts (with balances), transactions (own-account transfers stay paired), categories, bills, budgets, goals, loans and review notes. It only works in an empty household so nothing is doubled, it is all or nothing, sample accounts are left out, and everything restored starts private to the person restoring. Comments, bill payment history, sharing choices and connections are not in a backup.

**Link transfers:** *Activity, Link transfers* pairs money that left one account with the same amount arriving in another within three days (last 120 days, only accounts you can edit). You confirm each pair; nothing is linked automatically, ambiguous matches are never guessed, and linking changes how entries are counted, not any balance. Linked transfers can be unlinked from their detail page, and a pair can be marked "separate" so it is not suggested again.

**PDF statements:** *Import* now accepts a PDF. Hearth reads the text layer in memory (the file is never kept), uses the column headings to put each amount in the right column, joins wrapped narration lines, and drops repeated page headings. It then goes through the same review screen as CSV, with the running-balance check, and **will not save until you tick that you compared the rows with your statement**. It refuses password-locked PDFs (Hearth never asks for the password) and scans or photos (no text recognition). It was tested only on made-up statements in two layouts, not on real ICICI, SBI or Bank of Baroda PDFs, so check the first rows carefully and prefer Excel or CSV when the bank offers it.

**Email reminders (optional):** off unless the server has `EMAIL_SMTP_URL`, `EMAIL_FROM`, `APP_URL` and `CRON_SECRET` set (see `.env.example`); otherwise the Alerts page says email is not set up. A person opts in from Alerts and must open a confirmation link sent to their address before anything else is sent (the link page needs a button press, so mail scanners cannot confirm for them). By default emails give only a count, never account names or amounts; the person can choose a detailed version. Each email has a stop link and a `List-Unsubscribe` header, nothing is sent twice in a day, the same set of alerts is not repeated within a week, and nothing is sent when there is nothing to say. **Hearth does not send on its own schedule.** Point your host's scheduler (cron, a platform cron job, or a GitHub Actions schedule) at `POST /api/cron/send-digests` once a day with the header `Authorization: Bearer <CRON_SECRET>`. It returns counts only. This was tested against a local SMTP sink, not a real provider.

**Auto-categorise rules:** *Auto-categorise* holds plain text rules ("description contains swiggy, money out, file under Food"). They fill in the category of new entries (typed, imported or from Quick add) that have none, and can be applied to existing uncategorised entries after a preview of what they would catch. Rules never change a category a person chose, never touch transfers, only touch accounts you can edit, and the first rule in priority order wins. Only adults manage rules. A "make a rule from this entry" link on each transaction suggests a pattern by skipping banking jargon and reference numbers. These are not AI guesses.

**Report library:** *Reports, All reports* holds 21 reports, grouped as Overview, Spending, Money in, Accounts and wealth, Plans and commitments, and Tidy-up. They include money in and out by month, spending by category with change from the period before, category trends, where you spend most often, largest payments, spending by weekday, by person and shared or personal, income sources, savings rate, account activity and balances, net worth, budget against actual, loans and their monthly interest, goals, what bills and subscriptions cost, bills due in 90 days, payments that look like subscriptions, entries without a category, record health, and a yearly summary. Each takes a period (and an account or category where it makes sense), can be printed, and downloads as a spreadsheet-safe CSV. Every figure is plain arithmetic on records you can see; private accounts of other members never appear, and totals-only accounts show only a balance.

**Ask Hearth (AI help):** *Reports, Ask Hearth* turns a question in plain words into the right report and period, and can add a short written summary. It is opt-in per household (an adult turns it on). The provider is chosen in *Ask Hearth → AI provider settings*: Anthropic, OpenAI, Ollama (a model on your own machine, no key needed) or any OpenAI-compatible service, with a *Load available models* button that lists what the provider offers so you can pick one (Ollama on a private address needs `AI_ALLOW_PRIVATE_URLS=1` on the server), with the household's own key stored encrypted (AES-256-GCM, needs `TOKEN_ENCRYPTION_KEY`), shown back only as its last 4 characters, and never logged. A server-wide `ANTHROPIC_API_KEY` still works as a fallback. Custom addresses must be public https; private, local and metadata addresses are refused (checked again after DNS lookup, and redirects are not followed). Self-hosters who want a local model can set `AI_ALLOW_PRIVATE_URLS=1`. Use is limited to 40 AI requests per household per day. The AI never calculates: the report engine computes every figure, the AI only picks a report and writes words about figures it was handed, and any summary containing a number that is not in the report is thrown away. Bank-description text is never sent (reports built from it share only headline figures). Without AI it falls back to matching words against report names. Verified with an injected fake provider and a local fake HTTP provider; not yet run against the real provider API.

**Phone app (Android):** `mobile/` is a separate React Native (Expo) app. It signs in to your Hearth server with its own per-device token (only a hash is stored on the server; you can sign a phone out under *Your data, Manage phones*), and shows Home, Activity, Reports (all the library reports), and an Add screen that works with no signal: entries wait on the phone with a unique reference and are sent when you are online, and the server never saves one twice. It keeps the last good copy of each screen for offline viewing, which is erased on sign out. It needs a Hearth server reachable from the phone over https (plain http only on your home network).
- **Get the APK:** the *Build Android app* workflow (Actions tab, Run workflow) builds `hearth.apk` and publishes it under Releases as "Hearth for Android (latest build)". Download it on the phone, open it, allow installs from that source if asked. The build is signed with Expo's default debug key, fine for installing on your own phone, not for a store.
- **Develop:** `cd mobile && npm install && npx vitest run && npx tsc --noEmit`, then `npx expo start` with the Expo Go app on a phone.
- **Not done:** the app has not been run on a real phone or emulator from this repo's build environment (only type-checked, unit-tested and bundled), iPhone builds, push notifications, and editing or categorising entries from the phone.

Not built yet (and not shown as if it were): real bank connections, phone notifications. See the roadmap in `docs/00-audit-and-plan.md`.

## Run it

Requires Node 22.13 or newer. No database server needed: data lives in a local SQLite file.

```bash
npm install
cp .env.example .env.local     # optional for Phase 1
npm run dev                    # http://localhost:3000
```

The database is created and migrated automatically on first use (`db/migrations/*.sql`). To migrate explicitly: `npm run db:migrate`.

Production: `npm run build && npm start`.

Checks: `npm run typecheck` and `npm test`.

## Layout

```
src/domain/       pure, tested money logic (amounts in integer minor units, periods, visibility rules, cash flow)
src/server/       auth, authorization, repositories, dashboard query
src/app/          pages and server actions
src/ui/           design system components
db/migrations/    numbered SQL migrations
docs/             plan, provider research
tests/            Vitest
```

## Privacy and security notes

- Money is stored as integers plus a currency code; no floating point for amounts.
- Every read and write of accounts and transactions goes through one access-level function. Other households' data is unreachable.
- Secrets live in environment variables only. Never commit `.env.local`.
- `node:sqlite` is marked experimental by Node; it is used behind a thin layer so it can be swapped for PostgreSQL later.
