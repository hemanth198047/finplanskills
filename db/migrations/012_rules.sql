-- "If the description contains X, file it under Y". Applied only to entries with no category yet; never overrides a choice a person made.
CREATE TABLE category_rules (
  id           TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  created_by   TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  match_type   TEXT NOT NULL CHECK (match_type IN ('contains','starts_with','equals')),
  pattern      TEXT NOT NULL CHECK (length(pattern) BETWEEN 2 AND 80),   -- stored lower case
  category_id  TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  direction    TEXT NOT NULL DEFAULT 'any' CHECK (direction IN ('any','in','out')),
  priority     INTEGER NOT NULL DEFAULT 100,                             -- lower runs first
  active       INTEGER NOT NULL DEFAULT 1,
  hits         INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL
);
CREATE INDEX idx_rules_household ON category_rules(household_id, active, priority);
