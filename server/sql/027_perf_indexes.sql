-- Stage 31: composite indexes that match the real list queries.
CREATE INDEX IF NOT EXISTS idx_tx_user_created ON transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_status_created ON transactions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user_status ON trading_sessions (user_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_target_time ON audit_log (target_user_id, timestamp DESC);
