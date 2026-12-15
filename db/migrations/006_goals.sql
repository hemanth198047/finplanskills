-- Phase 6: goals, sinking funds and the emergency fund. Money "set aside" is a tracked amount, not a separate bank account.

CREATE TABLE goals (
  id                       TEXT PRIMARY KEY,
  household_id             TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  created_by               TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  name                     TEXT NOT NULL,
  kind                     TEXT NOT NULL CHECK (kind IN ('goal','sinking_fund','emergency')),
  currency                 TEXT NOT NULL,
  target_minor             INTEGER CHECK (target_minor IS NULL OR target_minor > 0),   -- unused for the emergency fund, whose target is months of essentials
  target_date              TEXT,
  start_date               TEXT NOT NULL,
  repeat                   TEXT NOT NULL DEFAULT 'none' CHECK (repeat IN ('none','quarterly','half_yearly','yearly')),
  target_months            INTEGER CHECK (target_months IS NULL OR target_months BETWEEN 1 AND 24),
  essentials_override_minor INTEGER CHECK (essentials_override_minor IS NULL OR essentials_override_minor > 0),
  account_id               TEXT REFERENCES accounts(id) ON DELETE SET NULL,           -- where the money actually sits (informational)
  visibility               TEXT NOT NULL DEFAULT 'household' CHECK (visibility IN ('household','private')),
  archived                 INTEGER NOT NULL DEFAULT 0,
  notes                    TEXT,
  created_at               TEXT NOT NULL,
  updated_at               TEXT NOT NULL
);
CREATE INDEX idx_goals_household ON goals(household_id);
CREATE UNIQUE INDEX idx_goals_one_emergency ON goals(household_id, created_by) WHERE kind='emergency' AND archived=0;

CREATE TABLE goal_contributions (
  id           TEXT PRIMARY KEY,
  goal_id      TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  member_id    TEXT REFERENCES members(id) ON DELETE SET NULL,
  date         TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor <> 0),   -- positive = set aside, negative = taken out
  note         TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX idx_goal_contrib ON goal_contributions(goal_id, date);
