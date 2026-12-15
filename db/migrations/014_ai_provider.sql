-- Which AI provider a household uses. The key is stored encrypted (never in plain text) and is never sent back to the browser;
-- only the last 4 characters are kept in the clear so a person can tell which key is saved.
CREATE TABLE ai_provider (
  household_id TEXT PRIMARY KEY REFERENCES households(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL CHECK (provider IN ('anthropic','openai','custom')),
  model        TEXT NOT NULL DEFAULT '',
  base_url     TEXT NOT NULL DEFAULT '',
  key_enc      TEXT NOT NULL,
  key_hint     TEXT NOT NULL,
  updated_by   TEXT REFERENCES members(id) ON DELETE SET NULL,
  updated_at   TEXT NOT NULL
);
