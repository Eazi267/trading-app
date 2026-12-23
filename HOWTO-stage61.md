# Stage 61: iPhone tap fix, the admin "Needs you" queue, the held-profit flow, "Reopen a declined request", and a full session breakdown for clients

**Needs Stage 60 applied first.** Database change: **none** (no `npm run migrate`). Server restart: **yes**. **Restart `npm run dev` too**: this stage adds a `postcss.config.js` and Vite only reads that when it starts. Anyone signed out: **no**.

## What changed, and why

**1. iPhone: keys that were slow or needed two taps**
Safari on iPhone treats a tap on anything with a `:hover` style as "show the hover first", so the real tap only fires on the second touch. Android doesn't. Fix: one small build plugin (`postcss.config.js`, no new package) wraps **every** `:hover` rule in `@media (hover: hover)`, so touch screens never see hover rules. The custom dropdown, quick-find and admin search also react only to a real mouse for their highlight.
- **Honest limit:** I can't run a real iPhone or Safari here. I checked that the built CSS has no bare `:hover` left (83 rules guarded, 0 bare). Please test on your iPhone and, if it is still slow, tell me which button; there are other possible causes I listed in the notes (a tap during a scroll, the keyboard closing and shifting the page).

**2. Admin: the "Deposits & Withdrawals" page is now a "Needs you" queue**
- One big number (how many need you) with average and longest wait, worked out from real timestamps, never invented.
- Filter tabs with counts: All, Deposits, Withdrawals, Fees, Session results. Two groups: **Needs you** (ready to decide) and **Waiting on the client** (no proof yet, release fee unpaid).
- Every card shows what you need to decide: the **transaction ID**, the **client's bound wallet** ("Send to", with Copy; this was never visible to admins before), **how much the client can withdraw right now**, **what a fee payment covers**, and warnings for an amount over balance or a network that does not match the bound wallet. Proof images load only when you open them.
- **Keyboard:** ↑/↓ (or j/k) move, **Enter arms** Approve and **Enter again confirms** (it lapses after 6 seconds, Esc cancels), **D** declines. Nothing fires while you type in a box. Key hints hide on touch screens.
- **Decline** has quick reason chips and a free line. The reason is saved in the audit log.

**3. Sessions that finish above the payout limit**
- The result and the held extra are **one card**: a dot meter (paid vs held), the payout rule, and a 3-step track: Result, Release fee, Release the extra. You can **set the release fee on the card itself** (amount in dollars and cents) and then press **Certify and release**.
- The **server now enforces the rule**: the held extra cannot be approved until its release fee is **paid** (a support-action override is still its own audited path). A release fee can only be tied to a **finished session that belongs to that client**, once.
- The client is told "Release fee added" with a link to that session, and the "held" notification no longer says "admin review".
- Client side: Sessions, session detail and the fee sheet explain it in plain words (translated in French, Spanish, Portuguese, Arabic, Chinese).

**4. NEW: Reopen a declined request (for a slip)**
- Right after you decline, a strip appears on the queue: **"Declined: Dan · deposit $75.00. Done by mistake? [Reopen…]"** (it stays 15 minutes).
- Any time later: the **Recently resolved** card has a **Declined** filter. Open a declined request and use **Reopen this declined request…**. You must give a reason (5 to 500 characters, with quick choices).
- What it does: the request goes **back to "waiting for review"**, the previous decision is cleared, and **you decide again**. Nothing moves money until it is approved. It works for deposits, withdrawals, fee payments, session results and held-profit releases. Reopened cards carry a **Reopened** chip.
- Safety checks (the server refuses, with a clear message): a deposit or fee payment whose reference the client has since sent again; a withdrawal the client can no longer cover (ask them to send a new one); a session entry that already has another one waiting or approved; anything that is not declined.
- Trail: audit entry `<type>_reopened` (reason, who declined, when), the history kept on the request, the client gets **"Your request is back under review"** and finance admins get a bell message. The client can see THAT it was reopened but never your reason or name.
- This is a deliberate, audited action, not an undo toast (undo toasts stay off for anything that moves money).

**5. NEW: clients can tap any session for a full breakdown**
Tap a past session (and now also an active or waiting one: "Full breakdown" / tap the card) to see:
- **Where it stands**: waiting to start, running (time left, value now, result so far), finished and waiting for certification, certified, **not certified** (with "Ask support about this session"), or cancelled.
- **What happened**: a timeline from the real records with dates: money set aside, started, trades placed, ended (and how: manually, timer ran out, ended by support), certification (and "put back under review" if you reopened it), release fee set and paid, extra released.
- **The money**: committed, value at the end, result, return %, payout limit, paid out, held above the limit, what was applied to the balance.
- **Trade analysis**: trades, win rate, best and worst trade, average hold time, long/short, highest leverage, markets, a bar per closed trade, and every trade listed.
- Every number comes from the session, trades and transactions. Nothing is estimated.

**Small fix:** the admin client page showed "(auto-expired)" never; it compared the wrong word. Fixed.

## Steps
1. **Stop the server** (`Ctrl+C`) and stop `npm run dev` if it runs separately.
2. **Copy the files.** Unzip. Drag `server` onto `C:\Dev\trading-app\server` and `src` onto `C:\Dev\trading-app\src` (Replace each time). Copy `postcss.config.js` into `C:\Dev\trading-app\` (next to `package.json`).
3. **Start the server**, then `npm run dev` again, and press **Ctrl+Shift+R** once.

## Try it (10 minutes)
1. **Queue:** sign in as admin > **Deposits & Withdrawals**. Try the filters, click a card, press ↓ then Enter twice on a request.
2. **Reopen:** decline any request > use the yellow strip > **Reopen…** > pick **Declined by mistake** > **Confirm reopen**. It is back in the queue with a **Reopened** chip. Look in **Audit Log** for `deposit_reopened`.
3. **Held profit:** Generate Clients (demo) makes capped sessions. In the queue open a **Session result** with "Over the payout limit": set a release fee on the card. As that client, open **Sessions** > the session: the held-profit panel and **Pay release fee**.
4. **Breakdown:** as a client, **Sessions** > tap a past session. Try the same on an active card ("Full breakdown") and on a phone.
5. **iPhone:** open the site on your iPhone (reload, or clear the site's data first) and tap around: it should react on the first tap.

## What I tested
Server suites: 12 (all earlier stages plus 34 new checks for the release-fee rule and 34 for reopening). Browser suites: 12 (all earlier stages plus 66 for the queue and 58 for reopen and the session breakdown, including phone widths 320, 360, 390 and 430). Everything passed. This is Chrome only.

## Honest limits
- Not tested on a real iPhone or Safari (see 1), a live host or real email.
- A decline from before this stage can be reopened too. A withdrawal declined long ago may be refused if the client's balance has changed.
- `src/pages/admin/money/AdminRequests.jsx` is an unused leftover from before. It is safe to delete when you like.
- Demo clients from Generate Clients create capped sessions that show up as "Session result" cards needing a release fee.

## Go-live reminder
This stage touches how money requests are reviewed. Before real money or real customers: set `SCENARIOS_SCOPE=demo` (or off), rotate the old `.env` secrets, use a stronger Postgres password, back up `KYC_ENCRYPTION_KEY`, and schedule regular `pg_dump` backups. Never put `server/.env` in a zip or in the site's settings.

## Files changed
- `postcss.config.js`
- `server/src/routes/fees.js`
- `server/src/routes/transactions.js`
- `server/src/utils/sessions.js`
- `src/components/AdminSearch.jsx`
- `src/components/CommandMenu.jsx`
- `src/components/RequestTypeIcon.jsx`
- `src/components/SelectMenu.jsx`
- `src/components/SessionDetailModal.jsx`
- `src/components/TransactionDetailModal.jsx`
- `src/components/admin/AuditEntry.jsx`
- `src/config/notificationTypes.js`
- `src/i18n/translations.js`
- `src/pages/Sessions.jsx`
- `src/pages/Transactions.jsx`
- `src/pages/admin/clients/detail/TradingSessionsSection.jsx`
- `src/pages/admin/money/AdminTransactionsView.jsx`
- `src/pages/admin/money/queue/NeedsYouQueue.jsx`
- `src/pages/admin/money/queue/QueueCard.jsx`
- `src/pages/admin/money/queue/SessionResultCard.jsx`
- `src/pages/admin/money/queue/parts.jsx`
- `src/pages/admin/money/queue/queueModel.js`
- `src/styles/held-profit.css`
- `src/styles/needs-you.css`
- `src/styles/redesign.css`
- `src/styles/session-detail.css`
- `src/utils/heldProfit.js`
- `src/utils/sessionAnalysis.js`
