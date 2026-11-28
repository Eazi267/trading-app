# Stage 25 — admin pages on phone

Phone only (≤600px); desktop is unchanged.
- **Admin Dashboard**: big AUM figure, swipe cards (pending requests, active sessions, unread support), tabs Overview | Top clients | Activity.
- **Clients**: combined-balance hero; list shows 40 at a time with "Show more" (also on desktop, so 281+ clients don't render at once).
- **Deposits & Withdrawals**: "awaiting" count hero + swipe totals, tabs Awaiting | Resolved | Chart; pending list pages 30 at a time; approve/reject buttons on their own line.
- **Client detail**: balance tiles are now plain rows. **Audit log**: filters are one swipeable row, full "Client: …" text kept. **Trading console**: KPI numbers no longer clipped.

**Apply:** unzip over the project, `npm run dev`, log in as admin, view at 360px. No server changes.
**Files:** AdminDashboardView, AdminUsers, AdminUserDetail, Transactions (admin view), fitNumbers.js, phonehome.css.
