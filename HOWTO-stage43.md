# Stage 43 — More Case Resolution tools (close / reactivate account, unbind wallet, reset 2FA, sign out, resend code)

Apply AFTER stage 42. No new packages (no `npm install` needed).

## Apply
1. Extract `pulse-stage43.zip` over the project and choose **Replace all**.
2. Database: open a terminal in `server` and run `npm run migrate`. You should see one line: `apply 033_support_account_kinds.sql`.
3. Restart the API (`npm run dev` in `server`) and the website (`npm run dev` in the project folder).

## What was added (Admin → Case Resolutions → New request)
Same rules as Stage 42: a Super Admin or Support Admin ASKS, a Super Admin APPROVES with their password; a Super Admin's own request needs a second confirmation. Six new kinds:

| Tool | What it does | Can't be asked when |
|---|---|---|
| **Close an account (deactivate)** | The client can no longer sign in and every signed-in session ends. Nothing is deleted: balance, history and bonuses stay. Sessions already running are NOT stopped (close them first if needed). | already closed |
| **Reactivate a closed account** | Brings the account back exactly as it was. The client gets a notification. | not closed |
| **Unbind a withdrawal wallet** | Removes the saved wallet so the client can save a new one. The request shows only the end of the address; the full old address is kept in the audit log. | no wallet saved |
| **Reset two-factor login** | For a lost authenticator: turns 2FA off, clears recovery codes, signs the client out everywhere. They log in with their password and turn it on again. | 2FA is not on |
| **Sign out of all devices** | Ends every signed-in session at once (for a possibly taken-over account). | — |
| **Resend email verification code** | Emails a new code (max one a minute, five an hour; valid 15 minutes). | account closed, email already verified |

Closed clients now show a **Closed** tag in Clients and on their page, and in the request form's client search.

## Two honest points about what you asked for
- **"Deleted" accounts:** Pulse never deletes real client accounts (the project rule is deactivate, never delete). So "retrieving a deleted account" is **Reactivate**, and the tool to remove access is **Close account**. Only demo accounts made by Generate Clients are hard-deleted, and those cannot be brought back (they are fake data).
- **"Unlock account":** Pulse has no per-account lockout, only rate limits that clear by themselves after 15 minutes. The real "locked out" cases are a lost authenticator (**Reset two-factor**), a suspected takeover (**Sign out of all devices**) and a missing verification email (**Resend code**). A forgotten password is already self-service (Forgot password on the login page).

## Test checklist (test accounts only)
1. Support Admin: New request → pick a client → **Close an account** → case ref + reason → send. Super Admin approves with password. The client's old session stops working, login says "wasn't found". Clients list shows **Closed**.
2. New request for the same client → **Reactivate** → approve → the client can sign in again and sees "Account active again" in notifications.
3. Pick a client with no wallet → **Unbind wallet** → the form says "No wallet is bound for this client." and Send is disabled. Bind a wallet as that client, ask again, approve → the wallet is gone from their Settings.
4. Turn on two-factor for a test client (Settings), then **Reset two-factor** → approve → they sign in with just the password.
5. **Sign out of all devices** → approve → the client's open browser is logged out on the next click.
6. **Resend code** for a client with an unverified email → approve. In test mode the code is printed in the server window (nothing is really emailed). Asking again within a minute is refused with a clear message and the request stays waiting.
7. Audit log: `user_deactivated`, `user_reactivated`, `wallet_unbound`, `two_factor_reset_by_support`, `sessions_revoked`, `verification_email_resent`, each with the case reference.

## Honest limits
- **Finance and Support Admins can still unbind a wallet directly** from a client's page (the older button, no approval). That route is unchanged; if you want wallet unbinding to go through approval only, tell me and I will remove the direct button.
- Closing an account does not touch money: it neither moves the balance nor stops running sessions or pending deposits and withdrawals. Finance can still process pending items.
- **Resend code** only works when email sending is set up (`EMAIL_PROVIDER`); without it the approval is refused with a message and nothing is recorded as done.
- Resetting two-factor is a sensitive step: it relies on the admin being sure who they are talking to. Write down what proof your team needs (for example a live video call, or confirming details from the account) before approving.
- The client notification texts are written in English by the server (as the other notifications are).

## Before real money (go-live checklist reminder)
These tools give staff power over who can log in and where withdrawals go. Before real money: decide in writing what proof is needed before a 2FA reset or wallet unbind, review the audit log for these entries regularly, and finish the rest of the list (`SCENARIOS_SCOPE=demo` or `off`, rotate old `.env` secrets, strong Postgres password, back up `KYC_ENCRYPTION_KEY`, regular `pg_dump`).
