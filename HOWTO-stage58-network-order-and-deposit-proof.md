# Stage 58: BEP20 first, reorderable networks, and an "Add proof" screen right after Request deposit

**Needs Stage 57 applied first** (some files below also contain Stage 57 changes). Database change: **none**. Server restart: **yes** (one small server file). Anyone signed out: **no**.

## What changed, and why

**1. BEP20 is now the first network**
- The built-in list for USDT is now **BEP20 (BSC), TRC20 (Tron), ERC20 (Ethereum), Polygon, Solana, Arbitrum One, Avalanche C-Chain**. The first one is the one **pre-selected** when a client opens the deposit form.
- That works with no setting at all, so BEP20 is first the moment you apply the zip.

**2. Rearrange the networks yourself in Business Settings**
- **Business Settings > Deposit setup > Network order.** Each coin (USDT, BTC) has its own list. Use the **up / down arrows** to move a network one place, or the **"Make first"** button (arrow to the top) to jump it to the top.
- The first row is tagged **Pre-selected**. A small link, **"Back to the built-in order"**, appears once you have changed a list.
- **It saves by itself** after a short pause. The Save button at the bottom is only for the other fields in that window.
- The "Network reference info" boxes in the same window follow your order too, so the address you type for BEP20 sits at the top.
- The order is used everywhere a client picks a network: the **deposit form, the withdrawal form, and Settings > bind a wallet**. A wallet a client already bound **keeps its network**; the order only changes what is listed first and pre-selected.
- Safety: the server checks the order is a plain list of names (at most 20 per coin, 40 characters each), only **admins with the settings permission** can change it, and every change is in the **audit log** as a settings update that names `depositNetworkOrder`. It cannot touch money. If a network is missing from a saved order, it is added at the end, so it can never vanish from the pickers.

**3. Request deposit now takes the client to "Add proof of payment"**
Right after a client presses **Request deposit**, they land on a new screen (`/deposit-proof/...`) that shows:
- the request they just made: amount, coin and network, order number, time, and a progress track (Submitted, Awaiting proof, Under review, Credited);
- your **network details** for that network (the text you wrote in Deposit setup) with a **Copy address** button, so they can still pay from this screen;
- **Add proof of payment:** attach screenshots, then **Submit proof**. A double tap sends one request (idempotency, from Stage 57). If they forget to attach a screenshot they get a clear message and nothing is sent;
- **I'll add it later:** goes to their history, where the deposit shows **Awaiting proof**.

After the proof is sent, the screen says **Proof received** and the request moves to **Under review**. Nothing is credited: you still review and approve it exactly as before. It is the same route and the same audit entry as the old **Submit proof** button inside the transaction sheet, which still works.

Coming back later: on **Deposit / Withdraw > recent requests**, a deposit that still has no proof now shows an **Add proof** link that opens the same screen. The screen also works as a direct link and after a reload. A client cannot open someone else's request (they are sent back), and a request that has already been reviewed shows its result with no upload form. Admins who open the page are sent back to their normal pages.

The new screen is translated (French, Spanish, Portuguese, Arabic, Chinese), like the other client pages. Admin pages stay English.

## Steps

1. **Stop the server** (`Ctrl+C`).
2. **Copy the files.** Unzip, drag `server` onto `C:\Dev\trading-app\server` and `src` onto `C:\Dev\trading-app\src`, choosing Replace each time. There is no `npm run migrate` this time.
3. **Start the server** (`npm run dev`) and press **Ctrl+Shift+R** in the browser once.
4. **Type your BEP20 address.** Business Settings > Deposit setup > Network reference info > **BEP20**. Without text there, clients will see the BEP20 network but no address card. Copy the address from your wallet app with its copy button rather than retyping it, and check the first and last 6 characters against the wallet.

## Try it (5 minutes)

1. **Business Settings > Deposit setup.** Under **Network order** press **Make first** on TRC20, wait two seconds, then sign in as a client: **Deposit / Withdraw** now lists TRC20 first and has it selected. Press **Back to the built-in order** and BEP20 is first again.
2. As a client enter an amount and press **Request deposit**. You land on **Add proof of payment**, with your BEP20 details and a copy button.
3. Press **I'll add it later**. In History the deposit says **Awaiting proof**. On **Deposit / Withdraw**, press the **Add proof** link under it.
4. Attach any screenshot and press **Submit proof** (try tapping it twice). It says **Proof received**, and the admin's request queue shows the screenshot to review.
5. Switch the site language to French and look at the same screen.

## Honest limits
- Only **deposits** forward to the proof screen. Fee payments still behave as before; their rows get the **Add proof** link, and I can forward them too if you want.
- Proof is **screenshots only**. A separate "transaction ID" text box would need a small database change; tell me if you want it.
- The platform does not know your real deposit addresses. They are whatever you type in Deposit setup, so a wrong character there means a client sends money to the wrong place. Check them carefully.
- Not tested on a real phone, Safari, a live host or real email. All checks ran in Chrome at desktop and phone sizes.

## Go-live reminder (this stage touches deposit details)
Before real money: set `SCENARIOS_SCOPE=demo` (or off), rotate the old `.env` secrets, use a stronger Postgres password, back up `KYC_ENCRYPTION_KEY`, schedule regular `pg_dump` backups, and have a second admin re-check every deposit address you publish.

## Files changed
`server/src/routes/settings.js`; `server/src/utils/networkOrder.js` (new); `src/App.jsx`; `src/components/TransactionDetailModal.jsx`; `src/config/paymentMethods.js`; `src/context/AppContext.jsx`; `src/context/SettingsContext.jsx`; `src/i18n/translations.js`; `src/pages/DepositProof.jsx` (new); `src/pages/Settings.jsx`; `src/pages/Transactions.jsx`; `src/pages/admin/system/businessSettings/DepositSetupModal.jsx`; `src/styles/deposit-flow.css` (new); `src/styles/redesign.css`; `src/utils/depositAddress.js` (new).

## Tested
- **New server checks (35/35):** order saved, trimmed and de-duplicated; eight kinds of bad input refused with nothing changed; clients and signed-out users cannot change it; the change is audited; other settings untouched; the proof route: owner only, screenshot required, images only, a repeat tap answered without a second audit entry.
- **New browser checks (61/61):** reorder arrows and "Make first" as admin on desktop and phone (finger-size buttons, no sideways scroll); the saved order reaches the client deposit form and the bind-wallet list; Request deposit forwards to the proof screen (scrambled id in the address, correct amount/coin/network, admin details with copy); no-screenshot message; double tap sends one request; "later" and the Add proof link; reload; another client's or admin's access refused; reviewed request shows no upload; French translation; no page errors.
- **Earlier stages re-run, all still passing:** server checks for Stages 43, 49, 51, 52, 53, 54 (view-as), 56, 57; browser checks for Stages 49, 50, 51, 52, 56, 57. One Stage 57 browser check was updated because a deposit now ends on the proof screen instead of staying on the form.
