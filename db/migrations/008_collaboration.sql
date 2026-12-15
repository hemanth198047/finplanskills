-- Phase 8: comments, monthly review notes, dismissed suggestions.
CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('transaction','goal','debt','bill')),
  target_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_comments_target ON comments(target_type, target_id, created_at);

-- Shared reflections for a month. Visible to the whole household by design.
CREATE TABLE review_notes (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('went_well','change','decision')),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_review_notes ON review_notes(household_id, month);

-- A person can dismiss an idea; it is stored only as the idea's key.
CREATE TABLE suggestion_dismissals (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (member_id, key)
);
