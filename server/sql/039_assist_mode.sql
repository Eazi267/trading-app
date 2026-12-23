-- Stage 55: the support access key and "assist mode".
--
-- A client can make ONE secret key in Settings and read it to a Super Admin who is helping them. The key is only a
-- permission slip: it proves the client agreed. It cannot log anyone in by itself (only a signed-in Super Admin can
-- redeem it, with their own password too), it works once, and the client can cancel it at any time.
-- The key itself is never stored, only a keyed hash of it (like a password), plus its last 4 characters so the client
-- can recognise which key is active.
CREATE TABLE IF NOT EXISTS support_access_keys (
  id          UUID PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  code_hash   TEXT NOT NULL UNIQUE,
  code_hint   TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ,            -- empty = no expiry (the default); SUPPORT_KEY_EXPIRE_DAYS can set one
  used_at     TIMESTAMPTZ,
  used_by     INTEGER REFERENCES users(id),
  revoked_at  TIMESTAMPTZ,
  revoked_how TEXT                    -- client | replaced
);
-- At most one live key per client: making a new one cancels the old one.
CREATE UNIQUE INDEX IF NOT EXISTS support_key_one_live ON support_access_keys (user_id) WHERE used_at IS NULL AND revoked_at IS NULL;

-- A support session now comes in two kinds: 'view' (Stage 54, look only) and 'assist' (Stage 55, opened with the
-- client's key; allows a short list of actions, all logged under the admin's own name).
ALTER TABLE view_as_sessions ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'view';
ALTER TABLE view_as_sessions ADD COLUMN IF NOT EXISTS key_id UUID REFERENCES support_access_keys(id);
ALTER TABLE view_as_sessions ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ NOT NULL DEFAULT now();
-- A plain visit number: it is how the client's Settings page refers to "that visit" (the id above is the secret in the cookie
-- and is never shown to anyone). Public ids scramble it on the way out, like every other number.
ALTER TABLE view_as_sessions ADD COLUMN IF NOT EXISTS visit_no SERIAL;
-- The client can report a visit ("I did not agree to this"). See routes/supportKey.js.
ALTER TABLE view_as_sessions ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMPTZ;
ALTER TABLE view_as_sessions ADD COLUMN IF NOT EXISTS dispute_reason TEXT;

-- Who typed a deposit/withdrawal request in on the client's behalf. A request an admin recorded cannot be approved
-- by that same admin (a second person must look at it).
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS recorded_by_admin_id INTEGER REFERENCES users(id);
