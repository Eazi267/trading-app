-- Stage 57: duplicate-submit protection ("idempotency keys").
--
-- WHY: a deposit request, a withdrawal request or "start session" costs real attention (and, for sessions, commits money).
-- A double tap, a flaky connection that makes the phone try again, or a browser "resend" must never create the same record twice.
-- The website now sends a random Idempotency-Key with each such request. The FIRST request with a key runs normally and its answer
-- is remembered here for a day; a repeat with the same key (same person, same route, same content) gets that remembered answer back
-- and nothing happens a second time. A key reused for a DIFFERENT request is refused.
--
-- Only successful answers are remembered, so fixing a typo and sending again with the same key is fine.
-- Rows are deleted after 48 hours.
CREATE TABLE IF NOT EXISTS idempotency_keys (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key           TEXT NOT NULL,
  method        TEXT NOT NULL,
  route         TEXT NOT NULL,
  request_hash  TEXT NOT NULL,
  status_code   INTEGER,          -- NULL while the first request is still running
  response_body JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
CREATE INDEX IF NOT EXISTS idx_idempotency_created ON idempotency_keys (created_at);
