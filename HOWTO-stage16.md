# Stage 16 – fixes: email change, menu scroll, history card, notifications, varied demo clients

## What was wrong / what changed
1. **Changed email, couldn't log in with it.** The Settings email box looked editable but the server never
   saved it. Now there is a proper "Change email" button: enter the new email + your current password.
   The old address gets a security notice, the new address gets a verification code, and you log in with the
   new address from then on. (Recorded in the audit log.)
2. **Menu couldn't scroll to Settings.** The slide-in menu was sized to `100vh`, taller than a phone's visible
   screen. It now uses the real visible height and has bottom padding so the last item is always reachable.
3. **Session results look.** The Transaction History summary is now one clean card: Session results as the
   headline, Deposited / Withdrawn side by side.
4. **Notifications empty.**
   - Admins now get notifications for: new deposit/withdrawal request, new support case or client reply,
     verification documents to review, new client signup (each only if their admin tier can act on it).
   - Accounts that had no notifications get a one-time fill-in built from their real transactions
     (clients: already-read history; admins: currently waiting requests).
5. **Demo clients with variety.** Each generated client now differs in country, phone, verified/unverified
   email, ID verification, investment tier, balance, and history: new sign-ups, funded-but-idle, active
   investors (some with a closed trade), veterans (settled sessions, withdrawals), clients with a request
   waiting for review, and high-balance clients. All balances come from real records.

## Install (PowerShell, project folder)
1. Unzip `pulse-redesign-stage16.zip` over the project (replace files).
2. In `server`: Ctrl+C, then `npm run dev`. No migration this stage.
3. Restart the site (`npm run dev`).
4. Existing demo clients stay as they are. To get the new varied ones: Generate Demo Clients ->
   "Remove all generated clients", then generate again.

## Note
If you changed your email before this fix, it was never saved: log in with your ORIGINAL email, then use
Settings -> Change email.
