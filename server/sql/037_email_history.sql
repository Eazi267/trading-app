-- Stage 53: a fuller email history.
-- sent_emails already recorded who got which email and whether it went out. Now it also keeps the address it was
-- sent to (so the history still reads correctly if a client later changes their email), the message text (so an
-- admin can see exactly what was sent), which way it was delivered, and the support case it belongs to.
-- One-time codes (verification, password reset, confirmation) are NOT recorded here: they never pass through
-- this table, because the text of those emails is a secret.
ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS to_email        TEXT;
ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS body_text       TEXT;
ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS provider        TEXT;
ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS support_case_id INTEGER REFERENCES support_cases(id) ON DELETE SET NULL;

UPDATE sent_emails e SET to_email = u.email FROM users u WHERE u.id = e.user_id AND e.to_email IS NULL;

CREATE INDEX IF NOT EXISTS sent_emails_recent ON sent_emails (created_at DESC);
CREATE INDEX IF NOT EXISTS sent_emails_status ON sent_emails (status, created_at DESC);
