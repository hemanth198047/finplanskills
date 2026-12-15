-- Entries made offline carry a random reference from the device, so syncing twice never duplicates them.
ALTER TABLE transactions ADD COLUMN client_ref TEXT;
CREATE UNIQUE INDEX idx_tx_client_ref ON transactions(household_id, client_ref) WHERE client_ref IS NOT NULL;
