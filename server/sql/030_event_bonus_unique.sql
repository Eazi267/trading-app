-- Pulse backend — Migration 30: one event bonus per client per event (Stage 41).
-- Enforced by the database, so two approvals racing each other (or a bug) can't pay the same event twice.
CREATE UNIQUE INDEX uniq_event_bonus_per_client_event
  ON transactions (user_id, (details->>'eventId'))
  WHERE type = 'event_bonus';

-- Finding "the bonus that was paid for this deposit" (used when a deposit is reversed) without scanning everything.
CREATE INDEX idx_bonus_by_deposit
  ON transactions ((details->>'depositTransactionId'))
  WHERE type IN ('signup_bonus', 'event_bonus');
