-- Adds Ollama (a model running on your own machine or network) as a provider. Its key is optional, so an empty key is allowed.
CREATE TABLE ai_provider_new (
  household_id TEXT PRIMARY KEY REFERENCES households(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL CHECK (provider IN ('anthropic','openai','custom','ollama')),
  model        TEXT NOT NULL DEFAULT '',
  base_url     TEXT NOT NULL DEFAULT '',
  key_enc      TEXT NOT NULL DEFAULT '',
  key_hint     TEXT NOT NULL DEFAULT '',
  updated_by   TEXT REFERENCES members(id) ON DELETE SET NULL,
  updated_at   TEXT NOT NULL
);
INSERT INTO ai_provider_new SELECT household_id,provider,model,base_url,key_enc,key_hint,updated_by,updated_at FROM ai_provider;
DROP TABLE ai_provider;
ALTER TABLE ai_provider_new RENAME TO ai_provider;
