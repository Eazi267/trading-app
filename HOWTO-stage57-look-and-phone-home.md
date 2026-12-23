# Stage 57: a Claude-and-Bybit look, a shorter phone home page, and protection against double taps

**Needs Stage 56 applied first.** Database change: **yes** (one small table). Server restart: **yes**. Anyone signed out: **no**.

## What changed, and why

**1. The phone home page (the one in your screenshot)**
- The three tier cards were 680px tall each, taller than the phone. They are now **short stacked cards (about 250px)**: name and price, one clear line about what the tier is, three small facts (session amount, length, loss cap) and a "Get started" row. All three tiers sit under each other, so they are easy to compare. No more hidden sideways swiping and no dots.
- The honest sentence stays readable: *"Payout capped; downside is not."* I first cut the text to two lines and it dropped the word "not", so I removed that cut.
- The top bar now **scrolls away** and only the small section tabs (Markets, Tiers, How it works...) stay pinned, so you get back screen space. The tabs also respect the iPhone notch.
- The first screen says more: a short heading, one line, and your **tick points in a list** (instead of chips you had to swipe sideways). The little live chart is hidden on phones, because it was only an illustration.
- Market rows: icon, name, tiny trend line, the price, and the **data source label right under the price** (so every price still shows where it came from).
- Measured at 360px wide: the tier block went from 2,046px to about 780px, and the whole page from 5,370px to about 4,900px.
- **Login and Sign up are untouched**, as you asked.

**2. A calmer "Claude-and-Bybit" look, in one file you can remove**
New file `src/styles/claude-look.css`. It borrows ideas, never anything from Claude itself (no logo, no star, no artwork):
- **Warm neutrals** instead of cold grey (a soft charcoal in dark mode, warm paper in light mode).
- **Serif headings** on big titles (a system serif font, nothing to download).
- **Hairline cards** with soft shadows, and **continuous "squircle" corners** where the browser can draw them (new Chrome; others keep ordinary round corners).
- Quick, reversible **press feedback** on buttons and rows (a half-finished tap can be cancelled smoothly).
- **Your brand colour is never touched.** It still comes from Business Settings, so you can still change it.
- **To switch the whole look off:** open `src/styles/redesign.css` and delete the one line `@import './claude-look.css';`. That is all.

**3. Bybit-style lists**
Transaction history was done in Stage 56 (day groups, coin and network line, amount on the right, status words, progress track). The other lists (notifications, markets, sessions, support cases, admin tables) already use the same flat-row style, so the look layer just makes them agree. I did not invent new row layouts for screens that already had one.

**4. Your list of 20 UI tips, honestly sorted**

| # | Tip | Status |
|---|---|---|
| 1 | Skeleton loaders | Already there |
| 2 | Optimistic updates | **Skipped on purpose for money** (a balance must never show something the server has not confirmed) |
| 3 | Command menu | **New**: press **Ctrl+K** (⌘K on Mac) or `/` when signed in as a client: jump to a page or start Deposit / Withdraw / Session / Support. Admins keep their own search |
| 4 | Shortcut hints | **New**: the "Ctrl K" badge on the search button |
| 5 | Undo toasts | **New, harmless actions only**: un-starring a market and "mark all as read" show an **Undo** for 6 seconds. Never for money |
| 6 | Stale-while-revalidate | **Not used for balances or transactions** (showing an old balance is risky). Skeletons remain |
| 7 | Pre-rendering | Skipped (needs a host with static rendering; later, at deployment) |
| 8 | BlurHash | Skipped (the site has almost no photos) |
| 9 | View transitions | Not done (browser support is still uneven) |
| 10 | Swipe-to-dismiss sheets | The bottom menu already had it; **now every pop-up window on a phone does**: drag the handle down to close |
| 11 | Interruptible animations | **New**: presses use transitions, so a half-finished tap smoothly reverses |
| 12 | Predictive back | Not possible in a website (apps only) |
| 13 | Hit slop | Already there (Stage 50) |
| 14 | Safe-area insets | **Completed**: `viewport-fit=cover` plus a browser theme colour, so the page fills the screen on notched phones without hiding behind the notch |
| 15 | One-time-code autofill | Already there |
| 16 | Tabular numbers | **Extended** to every money column, so digits line up |
| 17 | Balanced headlines | **New**: headings wrap evenly (no lonely last word) |
| 18 | Continuous corners | **New** (see 2 above) |
| 19 | Idempotency keys | **New, the important one**: see 5 below |
| 20 | Amazon safe triangle | Not needed (it is for hover menus with sub-menus; none here) |

**5. Double-tap protection for money requests (idempotency keys)**
The problem: on a bad connection a client taps **Request deposit**, nothing seems to happen, taps again, and now there are two deposit requests. Same for withdrawals, fee payments, adding proof, and starting a session.
- The screen now **locks the button while a request is running**, and the browser attaches a **one-time "ticket" (an Idempotency-Key)** to the request.
- The server remembers the ticket for 48 hours. If the **same ticket with the same content** arrives again (second tap, or a retry after a dropped connection), it **answers with the first result instead of making a second request**. A ticket reused with *different* content is refused. If the first request is still running, the second gets "still in progress, try again".
- Only successful answers are remembered, so a request that failed (for example "minimum deposit is 10") can be fixed and sent again straight away.
- If a client edits the form after a failed try, they get a new ticket, so the change is never swallowed.
- Table `idempotency_keys` (migration `041`). Old entries clean themselves up.

## Steps

1. **Stop the server** (`Ctrl+C`).
2. **Copy the files.** Unzip, drag `server` onto `C:\Dev\trading-app\server`, `src` onto `C:\Dev\trading-app\src`, and `index.html` into `C:\Dev\trading-app`, choosing Replace each time.
3. **Delete one old file by hand:** `C:\Dev\trading-app\src\components\front\SnapDots.jsx` (the swipe dots, no longer used). A zip cannot delete files, and leaving it does no harm, it is only tidy.
4. **Update the database.** In a terminal in `C:\Dev\trading-app\server` run `npm run migrate`. It should apply `041_idempotency.sql`.
5. **Start the server** (`npm run dev`) and press **Ctrl+Shift+R** in the browser once.

## Try it (5 minutes)

1. **Phone home page:** Chrome, F12, Ctrl+Shift+M, choose a 360-wide phone, open the home page. Scroll: the tiers are three short cards, the tab bar stays pinned, the header scrolls away.
2. **Look:** compare dark and light. Titles have a serif look. To undo, delete the one `@import` line in `redesign.css`.
3. **Quick find:** sign in as a client on desktop, press **Ctrl+K**, type "dep", press Enter.
4. **Undo:** Markets, star a coin, unstar it, press **Undo** in the toast. Notifications: **Mark all as read**, then **Undo**.
5. **Swipe to close:** on a phone-size window open any pop-up (for example Settings > Bind wallet) and drag the handle down.
6. **Double tap:** Deposit, press **Request deposit** twice quickly. You get **one** request in History, not two.

## Honest limits
- Not tested on a real iPhone/Android, Safari, or a live host. All checks ran in Chrome with phone sizes.
- Squircle corners only draw in newer Chrome-based browsers; elsewhere the corners are ordinary and nothing else changes.
- The idempotency table makes retries safe. It is not a payment processor; nothing moves real money here.

## Go-live reminder (money-related, so I am repeating it)
Before real clients: Super Admins with 2FA, at least two Super Admins, keep the 24-hour wait on support-bound wallets, never set `ASSIST_ALLOW_SELF_APPROVAL=1` on a host, and watch `assist_started`, `assist_visit_disputed`, `support_key_reset` in the audit log.

## Files changed
`index.html`; `src/App.jsx`, `src/api/client.js`, `src/i18n/translations.js`, `src/utils/idemKey.js` (new); `src/components/`: `CommandMenu.jsx` (new), `UndoToast.jsx` (new), `Modal.jsx`, `Topbar.jsx`; `src/context/`: `AppContext.jsx`, `NotificationContext.jsx`; `src/pages/`: `Home.jsx`, `Markets.jsx`, `Notifications.jsx`, `Sessions.jsx`, `Transactions.jsx`; `src/styles/`: `claude-look.css` (new), `dash.css`, `phone-front.css`, `redesign.css`; `server/sql/041_idempotency.sql` (new); `server/src/middleware/idempotency.js` (new); `server/src/routes/`: `transactions.js`, `sessions.js`, `fees.js`, `notifications.js`. Removed: `src/components/front/SnapDots.jsx` (delete by hand).

## Tested
- **New server checks (43/43):** a repeat with the same ticket gives the first answer, different content is refused, failed requests leave no ticket behind, a second client cannot reuse someone else's ticket, ids stay scrambled in replayed answers.
- **New browser checks (76/76):** phone home at 360 / 390 / 430 wide (no sideways scroll, tiers 234-276px tall, every price shows its source, pinned tab bar), Login and Sign up unchanged, look layer present and removable, Ctrl+K menu, undo toasts, swipe-to-close, tap-storm on Deposit and Start session creates one request.
- **Everything from earlier stages re-run and still passes:** server checks for Stages 43, 45, 48, 49, 51, 52, 53 (143), 54 (view-as 93, user-id login 110), 56 (147); browser checks for Stages 48 (74 + 26), 49 (71), 50 (64), 51 (157), 52 (105), 54 (28 + 6), 56 (61).
- Three old browser checks were rewritten because they tested the thing I deliberately changed: the sideways-swipe tier cards and dots (Stage 52), the dialog title bar position (Stage 50: the grab handle now sits above it), and dialog corner radius (Stage 50: 28px where squircle corners are drawn).
- Not tested: a real phone, Safari, a live host, real email.
