-- AI help is OFF until an adult in the household turns it on. When on, the question (and, for a written summary, the report's
-- figures) is sent to the AI provider the host configured. Calls are counted per day so cost and misuse stay bounded.
CREATE TABLE ai_settings (
  household_id TEXT PRIMARY KEY REFERENCES households(id) ON DELETE CASCADE,
  enabled      INTEGER NOT NULL DEFAULT 0,
  updated_by   TEXT REFERENCES members(id) ON DELETE SET NULL,
  updated_at   TEXT NOT NULL
);
CREATE TABLE ai_usage (
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  day          TEXT NOT NULL,
  calls        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (household_id, day)
);
