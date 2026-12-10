-- Pulse backend — Migration 31: a new kind of transaction for support adjustments (Stage 42).
-- Kept alone in its own file: PostgreSQL won't let a new enum value be used in the same transaction that adds it,
-- and the migration runner applies each file as one transaction. The next file does the rest.
ALTER TYPE transaction_type ADD VALUE IF NOT EXISTS 'adjustment';
