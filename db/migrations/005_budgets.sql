-- Phase 5: monthly category budgets, and money-in schedules (expected income) for the forecast.

CREATE TABLE budgets (
  id            TEXT PRIMARY KEY,
  household_id  TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  category_id   TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  amount_minor  INTEGER NOT NULL CHECK (amount_minor > 0),
  rollover      INTEGER NOT NULL DEFAULT 0,                  -- unspent money carries into the next month
  warn_percent  INTEGER NOT NULL DEFAULT 80 CHECK (warn_percent BETWEEN 50 AND 99),
  start_month   TEXT NOT NULL,                               -- YYYY-MM, where rollover counting begins
  created_by    TEXT REFERENCES members(id) ON DELETE SET NULL,
  updated_at    TEXT NOT NULL,
  UNIQUE (household_id, category_id)
);

-- A bill with direction 'in' is money that is expected to arrive (salary, rent received).
ALTER TABLE bills ADD COLUMN direction TEXT NOT NULL DEFAULT 'out' CHECK (direction IN ('out','in'));
