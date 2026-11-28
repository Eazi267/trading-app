# Stage 17 – phone polish (client + admin)

All changes are phone-only (screens 600px wide or less). Desktop is unchanged.

## What changed
- **Numbers**: big money figures use clean bold tabular numerals instead of wide monospace
  (`$225,263.42`, not `$225, 263.42`). Columns still line up.
- **Admin dashboard**: round quick-action row (Requests, Support, Trade, Clients, Broadcast) with red
  count badges; "Needs attention" and "Top clients" now come first, charts after.
- **Summary tiles** (Support Inbox, Audit Log): three tiles share one row.
- **Client Markets**: coin badge + coloured change pill on every row, no big blank chart block.
- **Client Balance**: Deposit / Withdraw / Invest are three equal full-width buttons that open the
  right tab on the Funds page.
- **Settings**: the Account ID card is stacked and the ID no longer breaks across lines.
- **Help page**: signed-in users no longer see "Ready to get started? Create your account".
- Checked in light and dark, 390px wide, no sideways scrolling on any client or admin page.

## Install (PowerShell, project folder)
1. Unzip `pulse-redesign-stage17.zip` over the project (replace files).
2. Restart the site (`npm run dev`). No server restart and no migration needed.
3. Open the site on your phone (or Chrome DevTools phone view) and look at Dashboard, Markets,
   Balance, Settings (client) and Admin Dashboard, Support Inbox.

## How it's built (for learning)
Everything lives in `src/styles/phonehome.css`, wrapped in `@media (max-width: 600px)`. Older phone rules
used very specific selectors, so a few new rules use `!important` or matching selectors to win.
