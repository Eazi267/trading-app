-- Stage 56: the support access key becomes a STANDING permission.
--
-- Stage 55 made a one-time key the client had to read out to support every visit. That does not work when the client is
-- asleep, in another time zone, or simply does not want the technical hassle. Now the client switches support access ON once
-- in Settings (like binding a wallet). There is ONE per client at a time, it stays until the client resets or turns it off, and
-- every use is shown to the client. The permission has a short ID (the last 4 characters, e.g. "7KQ2") so the client can tell
-- which one was used; there is no longer a secret text that anyone has to type, so no hash is stored.
ALTER TABLE support_access_keys ALTER COLUMN code_hash DROP NOT NULL;
ALTER TABLE support_access_keys ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ;
ALTER TABLE support_access_keys ADD COLUMN IF NOT EXISTS last_used_by INTEGER REFERENCES users(id);
ALTER TABLE support_access_keys ADD COLUMN IF NOT EXISTS use_count INTEGER NOT NULL DEFAULT 0;

-- A one-time key made under Stage 55 and not yet handed over would silently become a standing permission. Consent has to be
-- given on purpose, so those are cancelled; the client simply switches support access on if they want it.
UPDATE support_access_keys SET revoked_at = now(), revoked_how = 'replaced_by_standing'
 WHERE used_at IS NULL AND revoked_at IS NULL;
