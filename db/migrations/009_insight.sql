-- Phase 9: net worth history, alert thresholds.
-- Snapshots are per person because what a person can see differs.
CREATE TABLE net_worth_snapshots (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  currency TEXT NOT NULL,
  assets_minor INTEGER NOT NULL,
  liabilities_minor INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (member_id, date)
);

CREATE TABLE alert_settings (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  low_balance_minor INTEGER CHECK (low_balance_minor IS NULL OR low_balance_minor >= 0),
  large_spend_minor INTEGER CHECK (large_spend_minor IS NULL OR large_spend_minor > 0),
  updated_at TEXT NOT NULL
);
