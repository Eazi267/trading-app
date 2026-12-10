-- Pulse backend — Migration 34: link a case resolution to the real support case (Stage 45).
-- Until now a resolution carried a typed "case reference". Now the admin picks the client's actual support case from
-- the support desk, so the two records are joined: the request shows the case, the case shows its fixes, and when
-- the fix is done the case can be marked resolved (with a message to the client) in the same step.
--   support_case_id  the chosen support case (empty when the problem came by phone/email and a reference was typed)
--   close_case       true = when this request is carried out, mark the case resolved and tell the client
-- case_ref stays as the readable label of the case at the time of the request.
ALTER TABLE support_actions ADD COLUMN IF NOT EXISTS support_case_id INTEGER REFERENCES support_cases(id);
ALTER TABLE support_actions ADD COLUMN IF NOT EXISTS close_case BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_support_actions_case ON support_actions (support_case_id) WHERE support_case_id IS NOT NULL;
