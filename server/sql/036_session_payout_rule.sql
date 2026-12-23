-- Pulse backend — Migration 36: freeze a session's payout rule when it starts (Stage 49).
-- A tier's payout limit can now be a multiple of the session amount, a flat amount, the lower of both, or none.
-- The rule is copied onto the session when the client commits, so changing a tier later never moves the goalposts
-- for a session that is already running. Sessions that started before this migration have NULL here and keep using
-- their tier's rule as it is when they close (the behaviour they always had).
--   payout_rule  { "mode": "multiple|flat|lowest|none", "multiplier": 3, "flat": null }
ALTER TABLE trading_sessions ADD COLUMN IF NOT EXISTS payout_rule JSONB;
