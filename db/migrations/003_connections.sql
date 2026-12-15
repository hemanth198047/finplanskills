-- Phase 3: provider connections. Tokens are stored only encrypted (AES-256-GCM) and are removed when a connection is revoked.

CREATE TABLE connections (
  id               TEXT PRIMARY KEY,
  household_id     TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  created_by       TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,  -- only this member can see or manage the connection
  provider         TEXT NOT NULL,
  institution_id   TEXT NOT NULL,
  institution_name TEXT NOT NULL,
  simulated        INTEGER NOT NULL DEFAULT 0,                              -- 1 = fake data from the sandbox provider
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','revoked')),
  token_enc        TEXT,                                                    -- encrypted; NULL once revoked
  duration_days    INTEGER NOT NULL,
  created_at       TEXT NOT NULL,
  expires_at       TEXT NOT NULL,
  last_synced_at   TEXT,
  last_error       TEXT,                                                    -- redacted text, never raw provider output
  revoked_at       TEXT
);
CREATE INDEX idx_connections_household ON connections(household_id);

-- What the person was shown and agreed to, kept as written at the time.
CREATE TABLE consents (
  id              TEXT PRIMARY KEY,
  connection_id   TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
  household_id    TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  member_id       TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  data_types      TEXT NOT NULL,                                            -- JSON array
  statement_text  TEXT NOT NULL,
  granted_at      TEXT NOT NULL,
  expires_at      TEXT NOT NULL,
  revoked_at      TEXT
);

CREATE TABLE connection_accounts (
  connection_id           TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
  external_id             TEXT NOT NULL,
  account_id              TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  provider_name           TEXT NOT NULL,
  provider_balance_minor  INTEGER,
  provider_balance_as_of  TEXT,
  PRIMARY KEY (connection_id, external_id)
);

CREATE TABLE sync_runs (
  id            TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
  trigger       TEXT NOT NULL CHECK (trigger IN ('first','manual')),
  started_at    TEXT NOT NULL,
  finished_at   TEXT,
  status        TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','ok','error')),
  added         INTEGER NOT NULL DEFAULT 0,
  updated       INTEGER NOT NULL DEFAULT 0,
  removed       INTEGER NOT NULL DEFAULT 0,
  error         TEXT
);
CREATE INDEX idx_sync_runs_conn ON sync_runs(connection_id, started_at);

ALTER TABLE transactions ADD COLUMN connection_id TEXT;
CREATE INDEX idx_tx_connection ON transactions(connection_id);

-- Stays set even after a connection is stopped, so made-up data is never mistaken for real data.
ALTER TABLE accounts ADD COLUMN simulated INTEGER NOT NULL DEFAULT 0;
