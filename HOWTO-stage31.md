# Stage 31 — HOWTO (speed + cleanup + security check)
1. Unzip over your project.
2. `cd server && npm install` (adds `compression`), then `npm run migrate` (adds 4 database indexes), then restart the server.
3. Frontend: `npm run build` to see the new, smaller bundle.

## What changed
- **Screenshots no longer ride along with transaction lists.** Lists carry only counts; images load per transaction from `GET /api/transactions/:id/evidence` (owner or finance staff only). Admin list: 571 KB → 34 KB on the wire together with gzip.
- **gzip compression** on all API responses (`compression`).
- **Lazy-loaded pages:** first-visit JavaScript 1,144 KB → 318 KB. Charts (411 KB) now download only after login. Pages download as you open them.
- **Polling sleeps while the tab is hidden** (`src/utils/visibleInterval.js`) and refreshes once when you return.
- **Error screen** (`ErrorBoundary`) instead of a white page on a crash or a failed page download after a deploy.
- **Composite DB indexes** (`027_perf_indexes.sql`).
- **Cleanup:** removed Portfolio.jsx, Watchlist.jsx, coingecko.js, tradingMode.js, 8 unused functions, ~67 dead CSS rules (index.css/dashboard.css). `Statement.jsx` kept until you decide.
- **Production build** has no source maps and strips `console.*` / `debugger`.
- Bad ids in URLs (`/transactions/abc`) now answer 404 instead of a 500 error.

## "Can someone just use the Chrome console?"  — see SECURITY-NOTES in the chat reply
Run the proof yourself any time: `bash tools/security-probe.sh` (needs the API running; edit the two logins at the top). It logs in as a client and tries to reach admin data, other clients' data and privilege escalation — every attempt must be refused.
