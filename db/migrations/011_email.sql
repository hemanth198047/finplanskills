-- Opt-in email reminders. An address is only used after its owner confirms from a link sent to it.
CREATE TABLE email_prefs (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending','active')),
  detail TEXT NOT NULL DEFAULT 'summary' CHECK (detail IN ('summary','details')),
  address TEXT NOT NULL,                 -- the address that was confirmed, so changing the account email never redirects mail
  token_hash TEXT NOT NULL,              -- one random token, stored hashed; used for confirm and unsubscribe links
  last_sent_on TEXT,
  last_keys_hash TEXT,
  confirm_sent_count INTEGER NOT NULL DEFAULT 0,
  confirm_window_start TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_email_token ON email_prefs(token_hash);
