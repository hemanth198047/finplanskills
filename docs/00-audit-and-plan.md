# Household money app — audit, architecture and plan

_Status: Phase 0 done; Phase 1 done; statement import done; connections layer (sandbox only) done; bills and reminders done; budgets and cash-flow forecast done (see README). Note: the roadmap table below lists the integration layer as phase 2 and import as phase 3. They were built in the opposite order because statement import is usable today. Written 12 Dec 2026._

## 1. Project audit

| Item | Finding |
|---|---|
| Repository | `hemanth198047/finplanskills`, branch `main`, one "Initial commit" |
| Contents | `README.md` (one line), `LICENSE`, a Java-flavoured `.gitignore` |
| Code, stack, tests, CI | **None.** Nothing to preserve or migrate |
| Project instructions | None (`CLAUDE.md` and similar are absent) |
| Toolchain available | Node 22, npm 10, Python 3.13 |

**Conclusion:** this is a greenfield build, so there is no existing stack to follow. I am choosing one on its merits (section 2).

**Assumed target market:** India first (INR, EMIs, Asia/Kolkata, the Indian texts you listed). The product is built country-neutral: currency, locale and time zone are per household, and the integration layer is provider-independent. Tell me if another market should come first.

## 2. Proposed architecture

**Stack:** Next.js (App Router) + TypeScript, Tailwind CSS, Zod validation, Vitest tests, SQLite through Node's built-in `node:sqlite` with plain SQL migrations.

Why this stack:
- One deployable app, one language, mobile-first responsive UI, server-rendered pages (fast on phones).
- SQLite means `npm install && npm run dev` works with no database server and no native build step. All SQL sits behind a repository layer, so moving to PostgreSQL later is a contained change.
- The built-in SQLite driver avoids native addons, which are fragile in locked-down build environments.

**Layers (dependencies point downward only):**

```
src/app/            pages, server actions (thin: parse input, call services, render)
src/server/         auth, sessions, authorization (`can()`), repositories, services, audit log
src/integrations/   ProviderAdapter interface, registry, token vault, sync engine, adapters
src/domain/         PURE, deterministic, unit-tested money logic (no I/O, no AI)
src/ui/             design system components (accessible, themeable)
db/migrations/      numbered .sql files, applied at startup / `npm run db:migrate`
docs/               plan, integration research, security notes, provider setup guides
```

**Money rules**
- Amounts are stored as integer minor units plus an ISO-4217 currency code. No floats for money anywhere.
- All arithmetic lives in `src/domain` and is unit-tested. AI is never used for numbers; any later AI text is optional, off by default, and receives only what the user opts in to.
- Every figure carries a **provenance**: `imported`, `user_entered`, `inferred` or `estimated`, plus `as_of` time and source. The UI shows it with a consistent badge.

**Security baseline**
- Passwords hashed with scrypt (per-user salt). Sessions are random 256-bit tokens; only a hash is stored. Cookies are `HttpOnly`, `SameSite=Lax`, `Secure` in production.
- Every server action checks household membership and visibility through one `can(member, action, resource)` function; the UI hiding things is never the control.
- Provider tokens are encrypted with AES-256-GCM using a key from the environment (`TOKEN_ENCRYPTION_KEY`), decrypted only inside the sync worker, never sent to the browser, never logged.
- A log-redaction helper strips tokens, account numbers and amounts from error output.
- Append-only audit trail for consent, connection, sync, sharing changes, export and deletion.
- No analytics, no ad tech, no data sale.

## 3. Data model (summary)

- `users`, `sessions`
- `households` (name, currency, locale, time zone, sharing style)
- `members` (user or managed profile, role: owner / adult / teen / child / dependent, age band)
- `invitations`
- `accounts` (kind: cash, bank, card, deposit, loan, investment, asset, other; currency; balance, `balance_as_of`, `balance_source`; owner member; `visibility`)
- `account_grants` (per-member access: totals only / selected details / full)
- `connections` (provider, institution, status, consent id, scopes, expires_at, last_synced_at, error; encrypted token ref)
- `consents` (what was shown, accounts, data types, duration, timestamps)
- `transactions` (amount_minor, currency, posted_at, pending, description_original, merchant, category_id, payer member, account, scope shared/personal, kind: income / expense / transfer / lend / borrow / repay / refund, `source`, `verification`, `external_id`, `dedupe_key`, `transfer_group_id`, reimbursement state)
- `transaction_splits`, `transaction_corrections` (user edits are stored separately and re-applied after every sync, never overwritten)
- `categories` (household-editable, tiers: essential / important / optional / future)
- `bills`, `bill_payments`, `recurring_rules`, `reminders`
- `budgets`, `budget_lines`
- `goals`, `goal_contributions`, `sinking_funds`
- `debts`, `debt_payments`
- `assets`, `valuations` (net worth over time)
- `comments`, `reviews`, `suggestions` (with evidence and dismissals)
- `import_batches`, `import_rows` (statement fallback, review-before-save)
- `audit_events`

## 4. Provider-independent integration design

```
UI consent screen ──► ConnectionService ──► ProviderAdapter (interface)
                                              ├─ manual           (always available)
                                              ├─ file-import      (CSV / OFX / QIF now, PDF later with review)
                                              ├─ sandbox-sim      (clearly labelled SIMULATED, for demos and tests)
                                              └─ real adapters    (AA via TSP; Plaid/TrueLayer/etc. elsewhere) — NOT LIVE until credentials exist
```

`ProviderAdapter` exposes: `capabilities()` (which data types and fields it can supply), `startConsent()`, `completeConsent()`, `listAccounts()`, `fetchTransactions(since)`, `fetchBalances()`, `fetchLoans()`, `revoke()`, `deleteData()`, and `health()`. Adapters return normalized records; the sync engine does the rest.

**Sync engine rules** (all unit-tested):
- Idempotent upsert keyed on `(connection, external_id)`, with a content-hash fallback when a provider has no stable id.
- Pending → posted replacement; reversals and refunds linked to the original.
- Own-account transfer detection (opposite amount, close date, two of the user's accounts) is *suggested*, then confirmed by the user; confirmed transfers are excluded from income and expense.
- Original provider description is preserved; normalized category is stored separately; user corrections are replayed on top of each sync.
- Every record shows source, freshness and verification state. Missing data is shown as "not provided by this source", never guessed.

## 5. Providers: what the research found

Sources are linked in `docs/01-provider-research.md`. Summary:

**India (Account Aggregator framework, RBI-regulated)**
- Data moves only against a signed, user-approved consent; the user authenticates in the AA's own app, never in ours.
- Per RBI and Sahamati, only entities regulated by RBI, SEBI, IRDAI or PFRDA can take part as **Financial Information Users (FIUs)**. Setu's licensing page says the same. A household app without such a licence has two options: obtain one, or partner with a regulated entity that acts as the FIU while we build the product on top (one secondary source describes this; **to be confirmed with Sahamati or a TSP**).
- Technology Service Providers (Setu, Finvu, Anumati/Perfios, Onemoney/MoneyOne, Protean, FinBox) sell FIU modules. Finvu, Anumati, Setu and Onemoney publish **sandboxes**.
- Data types in the RBI directions include deposits, mutual funds, equities, ETFs, bonds and similar. Which banks and which loan or credit-card fields are actually available varies by institution and is **not verified**.
- Pricing and approval timelines are not published; quotes are needed. I will not state costs I cannot source.

**US / Canada / UK / EU**
- Plaid (US, Canada, UK, EU), TrueLayer, Tink, Yapily, Salt Edge, Enable Banking. Pricing is mostly sales-led. One tracker reports GoCardless has stopped onboarding new customers to its free Bank Account Data product; verify before relying on it.

**Decision:** build the interface and a clearly-labelled simulated adapter now. Mark **no** real connection as live until you hold sandbox credentials and, for India, a regulated FIU partner. Manual entry and statement import are the fully working paths.

## 6. Implementation plan (each phase is pushed to `main` and keeps the app usable)

| Phase | Scope |
|---|---|
| **0** | This plan, provider research, setup docs |
| **1** | App scaffold, bright accessible design system, sign-up/sign-in, household + members + roles, **visibility controls**, manual accounts, manual income/expense/transfer entry, first-screen dashboard answering the eight questions, fictional demo data, tests |
| **2** | Integration layer, consent screen (institution, accounts, data types, duration), simulated adapter, sync engine (idempotent, dedupe, corrections preserved), sync status and health, revoke / delete, audit trail |
| **3** | Statement import (CSV/OFX/QIF) with review screen; PDF only with explicit preview and confirmation |
| **4** | Bills, recurring items, calendar, reminders, match-confirmation |
| **5** | Budgets (period, rollover, thresholds) and cash-flow forecast with shortfall explanations |
| **6** | Goals and sinking funds, emergency-fund coverage (**done**) |
| **7** | Debts / EMIs, payoff comparisons (avalanche vs snowball) with stated assumptions (**done**) |
| **8** | Comments, monthly household review, explainable suggestions with evidence and dismissal (**done**) |
| **9** | Reports, alerts, export/backup/account deletion, net worth and independence scenarios (ranges, never one date) (**done**) |
| **Later** | Lessons and family activities (with cited historical sources), i18n catalogs, PWA offline entry (**done**: six lessons, English and a first-draft Hindi catalog, installable app with offline Quick add that syncs without duplicates) |

## 7. External dependencies (what is truly required)

| Need | Required for | Fallback until then |
|---|---|---|
| `TOKEN_ENCRYPTION_KEY` (32 random bytes) | storing provider tokens | auto-generated dev key, warned loudly |
| A TSP / AA sandbox account (e.g. Setu, Finvu) | live-style consent flow | simulated adapter |
| A regulated FIU partner or licence (India) | **any production AA access** | CSV/OFX/QIF import, manual entry |
| Plaid / TrueLayer / Tink credentials | non-India markets | same |
| Email/SMS provider | invitations and reminders by message | in-app reminders and copyable invite links |

## 8. Risks and assumptions

- **Regulatory:** production AA access is gated by licensing; the app must not imply otherwise. Mitigated by honest labels and a complete manual/import path.
- **Household privacy:** members may not want shared visibility. Mitigated by per-account visibility, per-member grants and server-side checks; connecting an account never auto-shares it.
- **Incomplete data:** banks omit fields and cash is invisible. Every screen shows coverage and freshness; absence of a payment never implies non-payment.
- **Children's data:** teen/child profiles get restricted views by default; legal guidance on minors' data (e.g. India's DPDP rules) must be reviewed before launch. I am not giving legal advice.
- **Not advice:** the product is a planning tool, not a licensed financial adviser, and says so.
- **SQLite:** fine for a single-host family app; PostgreSQL migration path is kept open.
