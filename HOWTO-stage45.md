# Stage 45 — Pick the support case, don't type it (and resolve it in the same step)

Apply AFTER stage 44. **One database change** (migration 034), server change, no new packages.

## Apply
1. Extract `pulse-stage45.zip` over the project and choose **Replace all**.
2. Update the database. In PowerShell:
   ```
   cd C:\Dev\trading-app\server
   npm run migrate
   ```
   Why: two new columns on `support_actions` link each request to a real support case (`support_case_id`) and remember whether the case should be closed when the fix is done (`close_case`). Old requests keep working; they simply have no linked case.
3. Restart the server (`npm run dev` in `server`) and the website (`npm run dev` in the project folder), then hard-refresh (Ctrl+F5).

## How it behaves now
**New request (Case Resolutions → New request, or "Resolve a case" on a client's page)**
1. Choose the client. Their support cases appear as a list: subject, case number, topic, when it was opened, the first line the client wrote, the transaction it is about (if any), and how many fixes are already done or waiting. Open cases are on top, resolved ones below.
2. **Click the case.** No typing. The client's own cases are the only ones offered, and the server refuses a case that belongs to someone else.
3. Tick or untick **"When this fix is done, mark the case resolved and tell the client"** (ticked by default).
4. Choose what to do, write the reason (admins only), and send. Nothing changes for the client until a Super Admin approves it, exactly as before.

**When the request is approved and carried out**
- The money or account change happens (as in stages 42 and 43).
- If the box was ticked, **in the same database transaction** the case is marked **resolved**, a message is added to the case thread for the client ("Good news: we have resolved this case. The change made on your account: Credit $50.00. …" plus your optional client note, never your internal reason), the client gets a notification that opens that case, and the audit log gets a `support_case_resolved` entry. If the fix fails, the case stays open.
- Rejecting or cancelling a request never touches the case.

**Several fixes for one case.** Leave the box **unticked** on the first fixes and tick it on the last one. After you send a request, the green message has an **"Add another fix for this case"** button that reopens the form with the client and case already chosen.

**From the Support Inbox.** Every case now has a **"Request a fix"** button (only for admins who may use Case Resolutions). It opens the request form with that client and case already chosen. The case also lists the fixes already asked for ("Credit $50.00 · done").

**When the problem did not come through the support desk** (a phone call, another ticket tool): click "Type a reference instead" and type it, like before. A client with no support cases at all goes straight to this.

**Case Resolutions list.** The case on each request is a link that opens the case in the Support Inbox, shows its subject, and says "Closes the case when done" (waiting) or "Case resolved" (done).

## Two small fixes found while testing
- Links like `/admin/support?case=12` (the ones inside notifications) now really open that case; before, the page ignored the `case` part.
- **Support Inbox on a phone showed an empty area after tapping a case** (the conversation was hidden by the phone styles). Fixed.

## Test checklist
1. Open a case as a client (log in as a client, Support → New case).
2. As a Support Admin: Case Resolutions → New request → that client. Your client's case should be in the list; click it.
3. Credit $5 with the box ticked, send. Log in as a Super Admin, approve with your password. Check: case is **Resolved** in the Support Inbox, the thread has the new message, the client has a notification.
4. Make two cases and two fixes on one case: first unticked (case stays open), second ticked (case closes).
5. In the Support Inbox open a case, press **Request a fix**; the form opens with the case chosen.
6. Pick a client with no cases: you should be asked to type a reference.
7. Reject a request that had the box ticked: the case stays open.

## Honest limits
- The case is named by its number on the support desk (`Case #12`). **Stage 46 replaces these running numbers with random, structured references** (see the next stage), because a plain counter tells everyone how many cases you have had.
- A request can link to one case only.
- An already resolved case can still receive a fix; it just stays as it is.
- The "tell the client" message is a short fixed sentence plus your optional client note. It is not translated (admin-written text, like every message in the case thread).

## Go-live reminder
This stage changes balances only through the same approved, audited path as stages 42–43, so the go-live list is unchanged. Still on it: set `SCENARIOS_SCOPE`, rotate the `.env` secrets, back up `KYC_ENCRYPTION_KEY`, regular `pg_dump`, and a written rule for who may request and who may approve balance changes.
