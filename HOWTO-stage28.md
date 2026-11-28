# Stage 28 — HOWTO
Unzip over your project (same folder structure), then `npm run dev`. No server changes, no migrations.

What changed
- **Session details**: tap any Past investment → modal with tier, amount, dates, leverage, result, cap, certification, trades (`SessionDetailModal.jsx`).
- **Notification deep links**: session notifications open `/sessions?session=<id>` (detail opens); deposit/withdrawal/balance ones open `/transaction-history?tx=<id>` (transaction modal). Mapping lives in `src/config/notificationTypes.js`.
- **Admin Clients**: coloured left bar + status text — red Flagged, amber Pending, green Session active.
- **Admin balances / Awaiting action**: slim one-line rows; approve/reject icons inline.
- **Fees**: deposit page shows an amber "You owe … Pay fee instead" bar when a fee is owed; "Pay this fee" is now a compact pill.
- **Home (phone only)**: instruments as list rows, tiers/features/steps as swipe cards, 2×2 stats. Desktop CSS untouched (all rules are inside `@media (max-width:600px)`).

Files: SessionDetailModal.jsx (new), Sessions.jsx, TransactionHistory.jsx, Transactions.jsx, Balance.jsx, AdminUsers.jsx, AdminBalanceView.jsx, notificationTypes.js, phonehome.css.
