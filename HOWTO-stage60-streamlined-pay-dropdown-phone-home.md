# Stage 60: simpler deposit and fee payment (and how they are recorded), a proper dropdown, and a Bybit-style phone home

**Needs Stage 59 applied first** (some files below also contain earlier-stage changes). Database change: **none**. Server restart: **yes** (two server files). Anyone signed out: **no**.

## What changed, and why

**1. Deposit: one simple form, then one "send it" screen**
- The **Deposit** page lost its clutter. It now has the amount, the coin/method, the network (a new dropdown) and the button. The address box and the "transaction ID" box are **gone from that page**, and one line says what comes next.
- **Request deposit** goes straight to a **"Send your payment"** screen with: exactly what to send ("Send $120.00 using USDT · BEP20"), the address with a **Copy address** button, a **Transaction ID** field and a screenshot box.
- **Proof can now be the transaction ID, a screenshot, or both.** One is enough. Before, only screenshots worked. An empty submit shows "Add a screenshot or the transaction ID."
- "I'll add it later" still works. The request stays open until your team reviews it.

**2. Fee payment: the same screen, plus what it pays**
- On **Balance** the **Fee balance** sheet is now the first step: it lists the fees, then asks **how you're sending funds** (coin chips + network dropdown) and has one button, **Pay fee $X**.
- **Pay fee** creates the payment and opens the same **Send your payment** screen. A **"This payment covers"** card lists each fee it will go toward, and "More than you owe (stays with your fee balance)" if the client pays extra. The covered fees are **locked at the moment of payment**, as before.
- If a fee payment is waiting for proof, the sheet says so and offers **Send it and add proof** (it will not start a second payment).
- **Pay a different amount** (small link) still opens the Deposit page in fee mode, for part payments.

**3. Recording: everything now leaves a trail**
- **Audit log** (new entries): `deposit_requested`, `withdrawal_requested`, `fee_payment_requested` (with amount, method, network, fees covered, extra), and `deposit_proof_submitted` now also says whether a transaction ID was added. No wallet addresses are copied into the log.
- **Finance staff are notified** ("New fee payment request", "Proof added") like the deposit request already did.
- **Transaction history detail** (client): a **Proof** row ("Transaction ID" or "N screenshots" and when) and, for fee payments, **Pays toward** listing the fees. Withdrawals and deposits keep their step tracker.
- The server **checks the method** on a fee payment (a method that does not exist or is switched off is refused) and proof can only be added **while the request is still pending**, and only by its owner.

**4. The dropdown**
- Your screenshot (the grey list in "New case request") is replaced by a new **SelectMenu**: rounded list in the site's font and colours, grouped headings, a tick on the chosen row, keyboard support (arrows, Enter, Esc, type to jump), and on a **phone it becomes a bottom sheet** with big rows. **Esc or a tap outside closes only the list**, never the dialog behind it.
- Used in: the **New case request** dialog (all four dropdowns), the **Deposit and Withdrawal network** pickers, the **"Show equivalent in"** picker, and the **Fee sheet** network picker.
- **Honest limit:** other pages still use the browser's plain dropdown (for example some admin filters and Settings). If you like this one I can convert the rest in one pass.

**5. Phone home, Bybit-style placement**
I could not open bybit.com from my tools, so this follows what I know of its phone home (hero, quick-action icons, markets with tabs, product cards), not a live look. Only your real content is used.
- Under the hero: **four round shortcuts**: Markets, Tiers, How it works, Help. This replaces the pinned text tabs on phones.
- **Markets now come before the tiers** on a phone. The list has **tabs: All / Crypto / Forex / Metals** (built from what you actually list), shows **four rows**, then **See all**. Every price still says where it comes from. **No made-up "24h change"** figures were added.
- The tiers, features, steps and questions follow, as in Stage 59. **Desktop is unchanged** (tiers before markets, no shortcut row).
- `src/components/front/PhoneRail.jsx` is no longer used. It is safe to delete later; I left it so nothing breaks.

New texts are translated (French, Spanish, Portuguese, Arabic, Chinese). Admin pages and the transaction detail sheet stay English.

## Steps
1. **Stop the server** (`Ctrl+C`).
2. **Copy the files.** Unzip, drag `server` onto `C:\Dev\trading-app\server` and `src` onto `C:\Dev\trading-app\src`, choosing Replace each time. No `npm run migrate`.
3. **Start the server** (`npm run dev`) and press **Ctrl+Shift+R** once.

## Try it (7 minutes)
1. **Dropdown:** admin > Support > Fixes > **New request**, pick a client, open **What do you want to do?**. Try the arrow keys, type "Wai", press Esc (the dialog stays). Repeat in Chrome's phone view.
2. **Deposit:** sign in as a client > Deposit. Notice the short form. Enter an amount > **Request deposit**. On the next screen type any text as the transaction ID > **Submit proof**. Open **Transaction History** and tap the deposit: you see the **Proof** row.
3. **Fee payment:** as admin, add a fee for a client. As that client: **Balance** > tap the red **Fee balance** card > pick USDT and a network > **Pay fee**. Check **This payment covers**, press **I'll add it later**, reopen the sheet and use **Send it and add proof**.
4. **Recording:** admin > **Audit Log**: find `deposit_requested`, `fee_payment_requested`, `deposit_proof_submitted`. The bell shows "New fee payment request" and "Proof added".
5. **Phone home:** open the site signed out in phone view: shortcut row, Instruments with tabs, then Tiers.

## Honest limits
- Withdrawals get the same audit entry as deposits (same code), but I tested the audit entry through deposits and fee payments, not through a full withdrawal.
- Not tested on a real phone, Safari, a live host or real email. All checks ran in Chrome at desktop and phone sizes (320 to 430 wide).
- Bybit placement is from my knowledge of its layout (their page could not be fetched), so tell me what you would like moved.
- The proof screen accepts any text as a transaction ID. Your team still checks it against the real transfer before approving.

## Go-live reminder
This stage touches how money requests are recorded. Before real money or real customers: set `SCENARIOS_SCOPE=demo` (or off), rotate the old `.env` secrets, use a stronger Postgres password, back up `KYC_ENCRYPTION_KEY`, and schedule regular `pg_dump` backups. Check the audit log regularly for the new `*_requested` entries.

## Files changed
`server/src/routes/fees.js`; `server/src/routes/transactions.js`; `src/components/FeeBalanceSheet.jsx`; `src/components/SelectMenu.jsx` (new); `src/components/TransactionDetailModal.jsx`; `src/components/admin/AuditEntry.jsx`; `src/context/AppContext.jsx`; `src/i18n/translations.js`; `src/pages/Balance.jsx`; `src/pages/DepositProof.jsx`; `src/pages/Home.jsx`; `src/pages/Transactions.jsx`; `src/pages/admin/support/fixes/NewRequestModal.jsx`; `src/styles/deposit-flow.css`; `src/styles/fee-sheet.css`; `src/styles/phone-front.css`; `src/styles/redesign.css`; `src/styles/select-menu.css` (new).

## Tested
- **New server checks (42/42):** a deposit request writes an audit entry (amount, method, network, no address) and tells finance; proof by transaction ID alone, by screenshot alone, and by both all work; neither is refused; the ID is trimmed and cut at 500 characters; another client cannot add proof; proof on a reviewed request is refused; a fee payment is refused for a made-up or switched-off method, a zero amount, no fees owed or signed out; a valid one returns the full request with the two fees it covers (oldest first) and the 7.50 extra, writes `fee_payment_requested`, notifies finance, and shows in the client's history.
- **New browser checks (170/170):** the dropdown (no native select left in the dialog, grouped list, app font, Esc closes only the list, keyboard and type-ahead, click outside, phone bottom sheet with 44px rows); the short deposit form; the send screen (address, copy, transaction ID field); proof by ID and by screenshot; the history Proof and "Pays toward" rows; the fee sheet (method chips, network dropdown, real amount), Pay fee to the send screen with "This payment covers", add-proof link, part payment; phone sizes without sideways scroll; phone home at 320, 360, 390 and 430 (four shortcuts, labels not cut off, markets before tiers, All/Crypto/Forex/Metals tabs, source labels kept, no % figures, shortcuts jump); desktop unchanged; French.
- **Older checks updated** for the intended changes (the network list is the new dropdown, the address is on the send screen, proof wording, phone shortcut row instead of tabs, four markets, Pay fee goes to the send screen), then re-run, all green: server suites 43, 49, 51, 52, 54, 56, 57, 58, 59, 60 and email 143; browser suites 49 (71), 50 (64), 51 (157), 52 (105), 56 (61), 57 (77), 58 (61), 59 (296), 60 (170).
