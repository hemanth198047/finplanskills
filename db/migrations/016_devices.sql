-- Sign-ins from the phone app. Only a hash of the token is stored, so a copy of the database cannot be used to sign in.
-- Each device can be revoked on its own from the web app.
CREATE TABLE device_tokens (
  id           TEXT PRIMARY KEY,                                   -- sha256 of the token
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  last_used_at TEXT,
  expires_at   TEXT NOT NULL
);
CREATE INDEX idx_device_tokens_user ON device_tokens(user_id);
