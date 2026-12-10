# Stage 42 — Case Resolutions (credit, deduct and finish actions to solve support cases)

Apply AFTER stage 41. No new packages (no `npm install` needed).

## Apply
1. Extract `pulse-stage42.zip` over the project and choose **Replace all**.
2. Database: open a terminal in `server` and run `npm run migrate`. You should see two lines:
   `apply 031_adjustment_type.sql` and `apply 032_support_actions.sql`.
3. Restart the API (`npm run dev` in `server`) and the website (`npm run dev` in the project folder).

## What it is
Admin → **Case Resolutions** (wrench icon). An admin ASKS for a change to fix a client's problem; a Super Admin APPROVES it. Nothing changes for the client until the approval. Every step is written to the audit log.

## Who can do what
- **Super Admin** and **Support Admin** can ask (create requests).
- **Only a Super Admin** can approve or reject. A Support Admin's request is approved by a Super Admin.
- A **Super Admin's own request** needs a second, separate confirmation by the same Super Admin or another one (the button says "Confirm my request").
- Every approval asks for the approver's **password again**. 5 wrong tries in 15 minutes pauses the approver for a while.
- Finance and Trading admins cannot see this page.
- An admin account with no tier counts as Super Admin (existing behaviour). To test the Support Admin side, create one in Admin → Accounts.

## The 9 tools
| Tool | What it does |
|---|---|
| Credit money / Deduct money | Adds a new "Account adjustment" record (+ or −). Max $1,000,000 per request, 2 decimals. A deduction cannot take money that is committed to a running session. |
| Complete / cancel a stuck deposit, withdrawal or fee payment | Runs the real approve / reject code, so bonuses, fees, notifications and rules behave exactly as a normal approval. |
| Release funds awaiting certification | Approves a pending session payout or capped-profit release. |
| Force-close a stuck session | Running session → settled normally (result then waits for certification, release it with the tool above). Not-yet-started session → cancelled. |
| Release a locked bonus early | Lets the client withdraw the bonus now. The original bonus record is untouched. |
| Waive a fee | The fee is marked "waived" and the client owes nothing for it. Never deleted. |
| Finish a stuck verification | Approve (you must tick "I checked the documents") or reject (a note for the client is required). |

Each request needs a **case reference** and an **internal reason** (admins only). A short **note for the client** is optional and is the only text the client sees.

## How it behaves
- A credit or deduction never edits a balance. It adds a record, and the balance is always calculated from the records.
- Credits and deductions appear for the client as "Account adjustment" in history, statements, notifications and balance. The client never sees your internal reason or case reference.
- Only things that can really be acted on today are offered in the form. When the approver clicks Approve, everything is checked again (a deposit may have been approved by finance meanwhile).
- Two people approving at once: the second gets "just decided by someone else". Nothing happens twice.
- An adjustment cannot be "reversed". To undo one, send an opposite request (credit ↔ deduct).
- On a client's page there is a **Resolve a case** button that opens the form for that client.

## Test checklist (test accounts only; you need 1 Support Admin + 2 Super Admins)
1. As the Support Admin: Case Resolutions → **New request** → pick a client → Credit money → $5, a case reference, a reason → **Send for approval**. It appears under *Waiting*, and a Super Admin gets a notification.
2. As a Super Admin: **Approve** → type a wrong password → clear error. Type the right one → "Done". The client's balance went up $5 and history shows "Account adjustment".
3. As the Support Admin: look at a waiting request. There is no Approve button, only **Cancel my request** (and "Waiting for a Super Admin" on other people's requests).
4. As a Super Admin: create your own request. The button says **Confirm my request**; approve it with your password. In *Done* it shows "Confirmed by the same Super Admin who asked". Do it again and have the OTHER Super Admin confirm it.
5. Reject a request: a reason is required, and the person who asked is notified.
6. Make a client with a stuck pending deposit → request "Complete deposit" → approve → the deposit is approved (and any first-deposit bonus is paid as usual).
7. Waive a fee on a client → the client's history shows "Fee (waived)" struck through, and Balance no longer shows it as owed.
8. Audit log: `support_action_requested`, `support_action_executed`, `support_action_rejected`, `support_action_cancelled`.

## Honest limits
- The "second confirmation" is a password re-entry by the same or another Super Admin. There is no waiting period and no limit on how often. If you want a stricter rule (e.g. never the same person for amounts above $X), tell me.
- The password-attempt counter is kept in memory, so it resets when the API restarts.
- If the very last database save fails after a "complete deposit" ran, the request stays waiting, and a retry is refused safely because the deposit is no longer pending. Reject the request in that case.
- Force-closing a running session does not release its result: send a second "release awaiting-certification funds" request.
- New client-page text ("Account adjustment" and notification texts) is machine-translated (French, Spanish, Portuguese, Arabic, Chinese), not checked by native speakers. Admin pages stay English on purpose.
- "Other tasks" you couldn't think of: I did not invent extra tools. Natural next candidates: unlock a locked account, unbind a withdrawal wallet through a request, resend a verification email. Say which you want.

## Before real money (go-live checklist reminder)
This adds a way for staff to change client balances. Before real money: keep it Super-Admin-approved only, review the audit log regularly (a monthly look at all `support_action_executed` entries), keep `SCENARIOS_SCOPE=demo` or `off`, rotate old `.env` secrets, use a strong Postgres password, back up `KYC_ENCRYPTION_KEY`, and run regular `pg_dump` backups. A manual credit/deduction can be a regulatory and accounting matter: write down who may request, who may approve and what evidence a case needs.
