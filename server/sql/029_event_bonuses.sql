-- Pulse backend — Migration 29: deposit bonus events (Stage 41).
--
-- An "event" is a time-limited deposit bonus an admin sets up in Business Settings: a percentage of a client's
-- deposit, valid between two moments, with optional conditions (minimum deposit, caps, verified clients only,
-- a client group) and a withdrawal lock. Events are never deleted — they are switched off (`active`) — so the
-- history of what was offered always stays readable.
--
-- The bonus itself is an ordinary approved transaction of the new type 'event_bonus' (see utils/depositBonuses.js),
-- so balances stay calculated from records. The one-bonus-per-client-per-event guarantee is migration 030
-- (enum values added here can't be used in the same transaction).
ALTER TYPE transaction_type ADD VALUE IF NOT EXISTS 'event_bonus';

CREATE TABLE bonus_events (
  id                    SERIAL PRIMARY KEY,
  name                  TEXT NOT NULL,
  description           TEXT,
  percent               NUMERIC(6, 2) NOT NULL CHECK (percent > 0 AND percent <= 300),
  starts_at             TIMESTAMPTZ NOT NULL,
  ends_at               TIMESTAMPTZ NOT NULL,
  min_deposit           NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (min_deposit >= 0),
  max_bonus_per_client  NUMERIC(18, 2) CHECK (max_bonus_per_client IS NULL OR max_bonus_per_client > 0),
  total_budget          NUMERIC(18, 2) CHECK (total_budget IS NULL OR total_budget > 0),
  audience              TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'new_clients', 'vip')),
  require_kyc           BOOLEAN NOT NULL DEFAULT false,
  lock_type             TEXT NOT NULL DEFAULT 'sessions' CHECK (lock_type IN ('none', 'days', 'sessions')),
  lock_value            INTEGER NOT NULL DEFAULT 3 CHECK (lock_value >= 0),
  active                BOOLEAN NOT NULL DEFAULT true,
  created_by            INTEGER REFERENCES users(id),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

-- Transaction IDs: event bonuses get their own letter (E) instead of the catch-all X.
CREATE OR REPLACE FUNCTION transaction_ref(prefix TEXT, kind TEXT, made TIMESTAMPTZ, n INTEGER)
RETURNS TEXT AS $$
  SELECT prefix || '-' ||
    CASE kind
      WHEN 'deposit' THEN 'D' WHEN 'withdrawal' THEN 'W' WHEN 'fee' THEN 'F' WHEN 'fee_payment' THEN 'P'
      WHEN 'session_settlement' THEN 'S' WHEN 'capped_profit_release' THEN 'R'
      WHEN 'referral_bonus' THEN 'B' WHEN 'signup_bonus' THEN 'G' WHEN 'event_bonus' THEN 'E'
      WHEN 'reversal' THEN 'V' ELSE 'X'
    END || '-' || to_char(made AT TIME ZONE 'UTC', 'YYMMDD') || '-' || lpad(n::text, 5, '0')
$$ LANGUAGE sql IMMUTABLE;
