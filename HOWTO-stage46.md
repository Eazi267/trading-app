# Stage 46 — Random IDs, and the XM letters on your existing accounts

Apply AFTER stage 45. **One database change** (migration 035), server and website changes, no new packages.

## Why
Your IDs ended in a running number (`PU-C-2612-0005`, `PU-D-261207-00021`) and carried the date. Open two accounts and subtract, and you know how many clients and transactions the business has, and when they joined. And changing the letters to `XM` only affected NEW records, because an ID never changes by itself, so your test accounts kept `PU`.

## The new ID
```
XM - C - K7R4 - M2QX - Q
|    |   |      |      +-- check character (a mistyped or misread ID is rejected)
|    |   |      +--------- 4 random characters
|    |   +---------------- 4 random characters
|    +-------------------- type: C client, A staff, D deposit, W withdrawal, F fee, P fee payment,
|                          S session result, R released profit, B referral bonus, G sign-up bonus,
|                          E event bonus, A adjustment, V reversal, T support case, X other
+------------------------- your company letters (Business Settings)
```
- **No running number, no date.** The 8 characters come from the database's strong random generator, so one ID tells you nothing about any other.
- Only digits 2 to 9 and consonants are used (no vowels, no 0/O, no 1/I/L): easy to read out loud, never spells a word.
- Transactions, accounts **and support cases** now all use it (support cases were `Case #12`, which also counted every case ever opened).

## Apply
1. Extract `pulse-stage46.zip` over the project and choose **Replace all**.
2. Update the database. In PowerShell:
   ```
   cd C:\Dev\trading-app\server
   npm run migrate
   ```
   Why: it adds the random-ID functions, a public reference to every support case, and a small table (`id_aliases`) that remembers old IDs. **Existing accounts and transactions are not changed by this step.**
3. Restart the server (`npm run dev` in `server`) and the website (`npm run dev` in the project folder), then Ctrl+F5.
4. Replace the IDs your test data already has (below).

## Replace your existing test IDs (once)
1. Admin → **Business Settings** → new card **IDs and references**.
2. Check the company letters say `XM` (change them there if not, press **Save letters**).
3. The table under **Existing IDs** shows how many accounts, transactions and cases are *old style* (running numbers) or *other letters* (new style but with `PU`).
4. Press **Update N existing IDs…**, read the box, type your password, press **Update IDs**.
5. Press **Reload now**. Every account, transaction and case now shows an `XM-…` random ID.

What the update does, and does not do:
- **All or nothing.** If anything fails, nothing changes. A Super Admin only, password asked, one audit entry written.
- An ID that is already the new style but with other letters only gets the letters swapped (`PU-C-K7R4-M2QX-Q` becomes `XM-C-K7R4-M2QX-Q`). Old-style IDs get a brand new random one.
- **The old ID is kept and still finds the record**: type it in the client search, or in **Find an ID** (same card). A client's page shows "was PU-C-…" next to the new ID.
- IDs quoted inside notifications, bonus records and saved case-resolution summaries are updated to the new ones.
- **What stays as written (on purpose):** the audit log (it can never be edited), emails already sent or waiting in the outbox, and messages typed inside support cases. Their old IDs still work in "Find an ID".
- Running it again changes nothing. If you ever change the company letters again, run it again: only the letters change, the random parts stay.

## Also new
- **Find an ID** (same card): paste a current or old ID, or just a piece of one (`K7R4-M2QX`), to open the account, transaction or case.
- Client list search finds a client by its old ID as well.
- Case Resolutions and the Support Inbox show the case reference (`XM-T-…`) instead of `Case #12`.
- Moved: the "ID letters" field is no longer in the logo dialog; it lives in **IDs and references**.

## Test checklist
1. **IDs and references** opens; examples show `XM-…`; the table shows your old IDs as *Old style* / *Other letters*.
2. Run the update. The table then shows everything *Up to date*; running it again says every ID is already up to date.
3. Clients list: every client is `XM-C-…`. Search for an old `PU-C-…` ID: the client still appears.
4. Make a deposit as a test client: its ID is `XM-D-` plus 8 random characters, no date.
5. Open two accounts side by side: nothing connects their IDs.
6. Sign up a new test client, and press **Generate clients**: random IDs again.
7. Support: a client opens a case; both sides see `XM-T-…`; **Request a fix** and the case picker show the same.
8. A client's Settings page shows the new account ID; the client can still sign in with their email as before.
9. **Find an ID**: paste an old transaction ID from an old email: it finds the transaction.

## Honest limits
- **The check character catches typing mistakes, it is not a secret.** What protects an account is that IDs are random AND that every page checks who is asking; knowing or guessing an ID gives access to nothing.
- **Internal row numbers still exist.** The database still numbers rows 1, 2, 3 internally, and the website's own requests still carry them (for example a page address like `/support?case=12`, or the data a page loads). They are never shown as an ID, but someone who opens the browser's developer tools sees the internal number of their own rows. Removing them completely means changing every page address and data call to use the public IDs instead: a bigger stage ("Stage 47: hide internal numbers"). Tell me if you want it before go-live.
- Emails that were already sent keep the ID they were sent with (it is found through the old-ID lookup).
- Do the replacement **while you are still testing**. After real clients have received statements and emails with their ID, replacing it makes those documents quote an ID that is no longer on screen (still findable, but confusing).
- The two old counters in the database (`uid_client_seq`, `uid_admin_seq`) are no longer used and are harmless.

## Go-live reminder
IDs are not money, but they are on statements and emails: **do not run "Update existing IDs" after launch**; choose the final company letters before the first real client signs up. Still on the list from before: `SCENARIOS_SCOPE`, rotate the `.env` secrets, back up `KYC_ENCRYPTION_KEY`, regular `pg_dump`, and a written rule for who may request and who may approve balance changes.
