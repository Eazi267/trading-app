# Stage 41 — Deposit bonuses (first-deposit % + event bonuses)

Apply AFTER stage 40. No new packages (no `npm install` needed).

## Apply
1. Extract `pulse-stage41.zip` over the project and choose **Replace all**.
2. Database: open a terminal in `server` and run `npm run migrate`. You should see two lines:
   `apply 029_event_bonuses.sql` and `apply 030_event_bonus_unique.sql`.
3. Restart the API (`npm run dev` in `server`) and the website (`npm run dev` in the project folder).

## Set it up (Admin → Business Settings)
- **Signup bonus** card → choose *A percentage of their first deposit* → set percent, minimum first deposit, maximum bonus and a withdrawal lock → switch it on → **Save**.
  Example: 100% and a $50 deposit = $50 bonus, so $100 reaches the account, as two separate records (the deposit and the bonus).
- **Event bonuses** card → **New event** → name, percent, start/end, minimum deposit, max per client, total budget, who can get it, verified-only, lock → **Create event**. Events are never deleted; switch them off instead.

## How it behaves
- First-deposit bonus: only on a client's FIRST approved deposit. Event bonus: only for deposits SUBMITTED inside the event window, once per client per event.
- If both apply, the client gets only the **larger** one (a tie goes to the first-deposit bonus). The other is noted on the record.
- The offer a client saw is saved on the deposit. The bonus is paid when an admin approves the deposit, worked out on the amount actually approved (so a corrected amount changes the bonus), and checked again at that moment (minimum, verified identity, first deposit, group, budget).
- Credit now, lock withdrawal: the client can trade with the bonus straight away. Only withdrawing it waits until N sessions are completed or N days pass. The lock is calculated from the records every time, never stored.
- Reversing a deposit also reverses the bonus it paid. Statements, history, notifications and the audit log all show the bonus.

## Test checklist (use test accounts only)
1. Set 100% / min $10 / max $100 / lock 2 sessions. As a NEW client deposit $50 → Deposit page shows "You would receive $50.00".
2. Admin → Deposits & Withdrawals: the pending deposit shows "Bonus on approval…". Approve it → the client has $100, history shows Deposit + First-deposit bonus.
3. Client → Withdraw tab: "Withdrawable now $50 · Locked bonus $50". Try withdrawing $100 → refused with a clear message.
4. Complete 2 sessions → the lock opens by itself.
5. Create an event active now (e.g. 50%, min $20). A second deposit of $40 from an existing client shows the event offer; after approval the event bonus appears.
6. Admin → client page shows "Locked bonus". Audit log shows `signup_bonus_granted` / `event_bonus_granted` / `bonus_event_*`.

## Honest limits
- New client-page text is translated (French, Spanish, Portuguese, Arabic, Chinese) by machine, not checked by native speakers. Admin pages stay English on purpose.
- Event budget counts a bonus as spent even if its deposit is later reversed (cautious by design).
- If an admin raises a deposit's amount at approval, the bonus is recalculated but never above the event's remaining budget.
- Deposit-matching bonuses are restricted in some countries, and bonuses attract multi-account abuse. Check the rules where you operate before real money, and keep the lock on.
- Before real money: `SCENARIOS_SCOPE=demo` or `off`, rotate old `.env` secrets, strong Postgres password, back up `KYC_ENCRYPTION_KEY`, regular `pg_dump`.
