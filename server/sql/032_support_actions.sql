-- Pulse backend — Migration 32: support actions (Stage 42).
-- A support action is a REQUEST by a permitted admin to change something for a client to solve a support case:
-- credit or deduct money, finish or cancel a stuck deposit/withdrawal, release funds awaiting certification, force-close
-- a session, release a bonus lock early, waive a fee, or finish a stuck verification.
-- Nothing happens when a request is created. It happens only when a Super Admin approves it (and re-enters their
-- password). Every request, who asked, who decided, why, and what happened stays in this table. Rows are never deleted.

CREATE TABLE support_actions (
  id              SERIAL PRIMARY KEY,
  kind            TEXT NOT NULL CHECK (kind IN (
                    'credit', 'deduct', 'complete_transaction', 'cancel_transaction', 'release_certification',
                    'close_session', 'release_bonus_lock', 'waive_fee', 'finish_verification')),
  user_id         INTEGER NOT NULL REFERENCES users(id),      -- the client the change is for
  case_ref        TEXT NOT NULL,                              -- the support case / ticket reference
  reason          TEXT NOT NULL,                              -- internal: why (admins only)
  client_note     TEXT,                                       -- optional: shown to the client on the record
  params          JSONB NOT NULL DEFAULT '{}'::jsonb,         -- what exactly: amount, target transaction/session/fee/bonus, decision
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executed', 'rejected', 'cancelled')),
  requested_by    INTEGER NOT NULL REFERENCES users(id),
  requested_tier  TEXT NOT NULL,                              -- their admin type when they asked
  requested_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_by      INTEGER REFERENCES users(id),
  decided_tier    TEXT,
  decided_at      TIMESTAMPTZ,
  decision_note   TEXT,
  self_confirmed  BOOLEAN NOT NULL DEFAULT false,             -- true when a Super Admin confirmed their OWN request
  result          JSONB                                       -- what happened (record ids, amounts)
);
CREATE INDEX idx_support_actions_status ON support_actions (status, requested_at DESC);
CREATE INDEX idx_support_actions_user ON support_actions (user_id, requested_at DESC);

-- Never two waiting requests for the same thing (the same transaction, session, fee, bonus or verification).
CREATE UNIQUE INDEX uniq_support_action_pending_target
  ON support_actions (kind, (params->>'targetId'))
  WHERE status = 'pending' AND params ? 'targetId';

-- Fees can now end as 'waived' (cancelled by an approved support action) besides outstanding / paid.
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_fee_status_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_fee_status_check CHECK (fee_status IN ('outstanding', 'paid', 'waived'));

-- Record references: adjustments get the letter 'A'.
CREATE OR REPLACE FUNCTION transaction_ref(prefix TEXT, kind TEXT, made TIMESTAMPTZ, n INTEGER)
RETURNS TEXT AS $$
  SELECT prefix || '-' ||
    CASE kind
      WHEN 'deposit' THEN 'D' WHEN 'withdrawal' THEN 'W' WHEN 'fee' THEN 'F' WHEN 'fee_payment' THEN 'P'
      WHEN 'session_settlement' THEN 'S' WHEN 'capped_profit_release' THEN 'R'
      WHEN 'referral_bonus' THEN 'B' WHEN 'signup_bonus' THEN 'G' WHEN 'event_bonus' THEN 'E'
      WHEN 'adjustment' THEN 'A'
      WHEN 'reversal' THEN 'V' ELSE 'X'
    END || '-' || to_char(made AT TIME ZONE 'UTC', 'YYMMDD') || '-' || lpad(n::text, 5, '0')
$$ LANGUAGE sql IMMUTABLE;
