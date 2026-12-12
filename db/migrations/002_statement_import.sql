-- Phase 2: statement import. Files are parsed in memory and never stored; only the parsed grid is staged until the person commits or cancels.

CREATE TABLE import_batches (
  id            TEXT PRIMARY KEY,
  household_id  TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  account_id    TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_by    TEXT REFERENCES members(id) ON DELETE SET NULL,
  filename      TEXT NOT NULL,
  raw_json      TEXT NOT NULL,          -- parsed cells of the file (not the file itself); cleared when committed or cancelled
  settings_json TEXT NOT NULL,          -- column mapping the person confirmed
  status        TEXT NOT NULL DEFAULT 'staged' CHECK (status IN ('staged','committed','cancelled','undone')),
  row_count     INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  committed_at  TEXT
);
CREATE INDEX idx_import_batches_account ON import_batches(account_id);

-- Remembers the confirmed column mapping per account, so the next statement needs no setup.
CREATE TABLE account_import_profiles (
  account_id    TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  settings_json TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

ALTER TABLE transactions ADD COLUMN import_hash TEXT;
ALTER TABLE transactions ADD COLUMN import_batch_id TEXT;
CREATE UNIQUE INDEX idx_tx_import_hash ON transactions(account_id, import_hash) WHERE import_hash IS NOT NULL;
CREATE INDEX idx_tx_import_batch ON transactions(import_batch_id);
