-- Debts: loans, EMIs and credit-card balances that a person types in and keeps up to date.
-- Amounts are positive integer minor units of the household currency (what is still owed).
CREATE TABLE debts (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('home_loan','car_loan','personal_loan','education_loan','credit_card','other')),
  lender TEXT,
  balance_minor INTEGER NOT NULL CHECK (balance_minor >= 0),
  balance_as_of TEXT NOT NULL,
  rate_bp INTEGER NOT NULL CHECK (rate_bp >= 0 AND rate_bp <= 10000),  -- yearly interest in basis points, 1050 = 10.50%
  payment_minor INTEGER NOT NULL CHECK (payment_minor >= 0),            -- EMI, or the minimum due on a card
  due_day INTEGER CHECK (due_day BETWEEN 1 AND 31),
  account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,           -- informational label only
  visibility TEXT NOT NULL DEFAULT 'household' CHECK (visibility IN ('household','private')),
  archived INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_debts_household ON debts(household_id, archived);

CREATE TABLE debt_balance_log (
  id TEXT PRIMARY KEY,
  debt_id TEXT NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
  member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  date TEXT NOT NULL,
  balance_minor INTEGER NOT NULL CHECK (balance_minor >= 0),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_debt_log ON debt_balance_log(debt_id, date);
