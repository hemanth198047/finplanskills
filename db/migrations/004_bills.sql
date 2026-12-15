-- Phase 4: bills, recurring payments and EMIs. Only the schedule is stored. Individual due dates are worked out from it,
-- and a row in bill_occurrences exists only once a person marks one paid or skipped.

CREATE TABLE bills (
  id                 TEXT PRIMARY KEY,
  household_id       TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  created_by         TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  name               TEXT NOT NULL,
  kind               TEXT NOT NULL DEFAULT 'bill' CHECK (kind IN ('bill','emi','subscription','rent','other')),
  amount_minor       INTEGER NOT NULL CHECK (amount_minor > 0),
  amount_is_estimate INTEGER NOT NULL DEFAULT 0,
  currency           TEXT NOT NULL,
  category_id        TEXT REFERENCES categories(id) ON DELETE SET NULL,
  account_id         TEXT REFERENCES accounts(id) ON DELETE SET NULL,       -- where it is usually paid from (optional)
  frequency          TEXT NOT NULL CHECK (frequency IN ('once','weekly','fortnightly','monthly','quarterly','yearly')),
  start_date         TEXT NOT NULL,
  end_date           TEXT,
  remind_days        INTEGER NOT NULL DEFAULT 3 CHECK (remind_days BETWEEN 0 AND 30),
  visibility         TEXT NOT NULL DEFAULT 'household' CHECK (visibility IN ('private','household')),
  active             INTEGER NOT NULL DEFAULT 1,
  notes              TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE INDEX idx_bills_household ON bills(household_id);

CREATE TABLE bill_occurrences (
  id             TEXT PRIMARY KEY,
  bill_id        TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  due_date       TEXT NOT NULL,
  status         TEXT NOT NULL CHECK (status IN ('paid','skipped')),
  amount_minor   INTEGER,                                                   -- what was actually paid
  paid_on        TEXT,
  transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,       -- the payment, when one is linked
  settled_by     TEXT REFERENCES members(id) ON DELETE SET NULL,
  settled_at     TEXT NOT NULL,
  UNIQUE (bill_id, due_date)
);
CREATE INDEX idx_occ_tx ON bill_occurrences(transaction_id);
