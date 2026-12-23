-- Stage 54: "Sign in as this client" — a view-only support view opened by a super admin.
-- One row per time it is used, kept forever (nothing is deleted; ending a view only fills in ended_at / ended_how).
-- The row's id is the secret in the browser cookie, so it is never copied into the audit log or any page.
-- It is tied to the admin's own login: if the admin signs out, changes password or is deactivated, it stops working.
CREATE TABLE IF NOT EXISTS view_as_sessions (
  id          UUID PRIMARY KEY,
  admin_id    INTEGER NOT NULL REFERENCES users(id),
  user_id     INTEGER NOT NULL REFERENCES users(id),
  reason      TEXT NOT NULL,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  ended_at    TIMESTAMPTZ,
  ended_how   TEXT   -- exit | expired | replaced | signed_out | target_unavailable
);
CREATE INDEX IF NOT EXISTS view_as_open_idx ON view_as_sessions (admin_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS view_as_user_idx ON view_as_sessions (user_id, started_at DESC);
