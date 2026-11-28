# Stage 18: Referral Network (admin)

Adds **Admin > Clients > Referral Network** (`/admin/referral-network`): a read-only picture of who invited whom.

## Apply
1. Unzip over your project (keeps folders). Files: `server/src/routes/referrals.js`, `server/src/routes/admin.js`, `server/src/utils/referralCode.js`, `src/pages/AdminReferralNetwork.jsx`, `src/App.jsx`, `src/components/navModel.jsx`, `src/components/MobileDock.jsx`, `src/styles/phonehome.css`.
2. No migration needed. Restart the server (`npm run dev` in `server`).
3. Page shows only when **Referrals** is switched on in Business Settings and your admin tier has manageSettings.
4. For sample data: Generate Demo Clients (about 4 in 10 are now "referred" by an earlier one, with a labelled $25 demo bonus). Remove old demo clients first for a clean mix.

## Using it
- Drag to pan, wheel / pinch / +/- to zoom, button with arrows = fit to screen.
- Tap a dot: card with balance, referrals, bonuses earned, who referred them, link to the account.
- Search dims everyone else. Size by balance or by referrals. Dashed ring = demo client.

## Also fixed
Generate Demo Clients could fail for bigger batches ("duplicate email"): two clients got the same random name, and the uniqueness check could not see unsaved rows of the same batch. It now checks inside the batch.

## Why it is safe
Server endpoint is admin-only and only reads. Balances use the same record-based rules as the rest of the app. No new libraries: the graph is plain SVG.

## Stage 18b: phone layout fixes + demo clients last
- **Clients list:** demo clients always sit underneath every real client, whichever sort you pick (Highest balance / Name / Newest). The "Combined balance" tile no longer gets clipped.
- **Client page (phone):** name and email no longer squeeze into a thin column; leverage and duration are one line (input + Apply) with the explanation underneath; "Open a position" is a tidy full-width form; open positions are cards instead of a table wider than the screen.
- **Scenario Control (phone):** the three stat tiles are readable rows; spacing between the session picker and the pair buttons.
Files: `src/pages/AdminUsers.jsx`, `src/pages/AdminUserDetail.jsx`, `src/pages/AdminScenario.jsx`, `src/styles/phonehome.css`.
