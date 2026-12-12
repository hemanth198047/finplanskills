-- Phase 1 foundation: people, households, visibility, accounts, transactions, audit.

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,          -- SHA-256 of the cookie token; the raw token is never stored
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE login_attempts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT NOT NULL COLLATE NOCASE,
  at         TEXT NOT NULL
);
CREATE INDEX idx_login_attempts ON login_attempts(email, at);

CREATE TABLE households (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  currency      TEXT NOT NULL DEFAULT 'INR',
  locale        TEXT NOT NULL DEFAULT 'en-IN',
  time_zone     TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  sharing_style TEXT NOT NULL DEFAULT 'partly_shared'
    CHECK (sharing_style IN ('shared','partly_shared','mostly_separate','shared_goals_private_accounts')),
  large_purchase_threshold_minor INTEGER,   -- optional approval threshold for big shared purchases (used in a later phase)
  is_demo       INTEGER NOT NULL DEFAULT 0, -- 1 = fictional demo data, always labelled in the UI
  created_at    TEXT NOT NULL
);

-- A member is a person in the household. user_id is NULL for managed profiles (e.g. a young child with no login).
CREATE TABLE members (
  id           TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  user_id      TEXT REFERENCES users(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  role         TEXT NOT NULL CHECK (role IN ('owner','adult','teen','child','dependent')),
  color        TEXT NOT NULL DEFAULT '#0FA3A3',
  created_at   TEXT NOT NULL,
  UNIQUE (household_id, user_id)
);
CREATE INDEX idx_members_user ON members(user_id);

CREATE TABLE invitations (
  id           TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,   -- SHA-256 of the invite token
  role         TEXT NOT NULL CHECK (role IN ('adult','teen','child','dependent')),
  invited_name TEXT NOT NULL,
  invited_by   TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires_at   TEXT NOT NULL,
  accepted_at  TEXT,
  revoked_at   TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE categories (
  id           TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  emoji        TEXT NOT NULL DEFAULT '🏷️',
  tier         TEXT NOT NULL CHECK (tier IN ('essential','important','optional','future','income')),
  archived     INTEGER NOT NULL DEFAULT 0,
  UNIQUE (household_id, name)
);

CREATE TABLE accounts (
  id               TEXT PRIMARY KEY,
  household_id     TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  owner_member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  kind             TEXT NOT NULL CHECK (kind IN ('cash','bank','card','deposit','loan','investment','asset','other')),
  currency         TEXT NOT NULL,
  opening_balance_minor INTEGER NOT NULL DEFAULT 0, -- liabilities (cards, loans) are stored negative
  opening_date     TEXT NOT NULL,
  visibility       TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private','totals_only','selected_details','shared_details')),
  source           TEXT NOT NULL DEFAULT 'user_entered' CHECK (source IN ('user_entered','imported')),
  connection_id    TEXT,                    -- set in Phase 2 when linked to a provider connection
  balance_confirmed_at TEXT,                -- last time a person confirmed the balance matches reality
  archived         INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL
);
CREATE INDEX idx_accounts_household ON accounts(household_id);

CREATE TABLE account_grants (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  level      TEXT NOT NULL CHECK (level IN ('totals','details','edit')),
  PRIMARY KEY (account_id, member_id)
);

CREATE TABLE transactions (
  id              TEXT PRIMARY KEY,
  household_id    TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  account_id      TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  payer_member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  kind            TEXT NOT NULL CHECK (kind IN ('income','expense','transfer','refund','lend','borrow','repay')),
  amount_minor    INTEGER NOT NULL,             -- signed: money in positive, money out negative
  currency        TEXT NOT NULL,
  date            TEXT NOT NULL,                -- YYYY-MM-DD in household time zone
  description     TEXT NOT NULL DEFAULT '',     -- what the person sees / edited value
  description_original TEXT,                    -- untouched text from the provider or statement
  merchant        TEXT,
  category_id     TEXT REFERENCES categories(id) ON DELETE SET NULL,
  scope           TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('shared','personal')),
  notes           TEXT,
  counterparty    TEXT,                         -- for money lent / borrowed
  transfer_group_id TEXT,                       -- two rows share this when they are one own-account transfer
  source          TEXT NOT NULL DEFAULT 'user_entered' CHECK (source IN ('user_entered','imported','inferred')),
  verification    TEXT NOT NULL DEFAULT 'confirmed' CHECK (verification IN ('confirmed','unconfirmed')),
  external_id     TEXT,                         -- provider id, for idempotent imports (Phase 2)
  pending         INTEGER NOT NULL DEFAULT 0,
  created_by      TEXT REFERENCES members(id) ON DELETE SET NULL,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX idx_tx_household_date ON transactions(household_id, date);
CREATE INDEX idx_tx_account_date ON transactions(account_id, date);
CREATE INDEX idx_tx_transfer ON transactions(transfer_group_id);
CREATE UNIQUE INDEX idx_tx_external ON transactions(account_id, external_id) WHERE external_id IS NOT NULL;

-- Append-only record of important events. Never contains tokens, credentials or transaction details.
CREATE TABLE audit_events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  household_id TEXT,
  actor_user_id TEXT,
  action       TEXT NOT NULL,
  target_type  TEXT,
  target_id    TEXT,
  detail       TEXT,            -- short human text, no sensitive values
  at           TEXT NOT NULL
);
CREATE INDEX idx_audit_household ON audit_events(household_id, at);
