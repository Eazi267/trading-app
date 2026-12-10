-- Pulse backend — Migration 28: server-side scenarios (Stage 32).
--
-- A scenario is a simulated price path for ONE symbol inside ONE session. It now lives on the server, so the
-- Trading Console, the client's balance, trade open/close and the final settlement all read the SAME price.
-- It only ever runs on demo-generated clients (enforced in the route); real clients always use the real feed.
CREATE TABLE session_scenarios (
  session_id        INTEGER NOT NULL REFERENCES trading_sessions(id) ON DELETE CASCADE,
  symbol            TEXT NOT NULL,
  mode              TEXT NOT NULL CHECK (mode IN ('neutral', 'bullish', 'bearish')),
  strength          INTEGER NOT NULL CHECK (strength BETWEEN 1 AND 3),
  volatility        INTEGER NOT NULL CHECK (volatility BETWEEN 1 AND 3),
  speed             INTEGER NOT NULL CHECK (speed BETWEEN 1 AND 10),
  price             NUMERIC(24, 8) NOT NULL,
  reset_level       TEXT,
  reset_started_at  TIMESTAMPTZ,
  reset_duration_ms INTEGER,
  reset_from_price  NUMERIC(24, 8),
  applied_by_id     INTEGER REFERENCES users(id),
  applied_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, symbol)
);
