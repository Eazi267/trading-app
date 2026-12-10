-- Stage 43 — more support-action kinds: close / reactivate an account, unbind a wallet, reset two-factor login,
-- sign out of all devices, resend the email verification code.
ALTER TABLE support_actions DROP CONSTRAINT IF EXISTS support_actions_kind_check;
ALTER TABLE support_actions ADD CONSTRAINT support_actions_kind_check CHECK (kind IN (
  'credit', 'deduct', 'complete_transaction', 'cancel_transaction', 'release_certification',
  'close_session', 'release_bonus_lock', 'waive_fee', 'finish_verification',
  'deactivate_account', 'reactivate_account', 'unbind_wallet', 'reset_two_factor', 'sign_out_everywhere', 'resend_verification'));
