# Stage 44 — Cleanup round 4 (no visual change)

Apply AFTER stage 43. No database change, no server change, no new packages.

## Apply
1. Extract `pulse-stage44.zip` over the project and choose **Replace all**.
2. Delete the leftovers the zip cannot delete for you. In PowerShell:
   ```
   cd C:\Dev\trading-app
   Remove-Item src\styles\phone.css, src\styles\phonehome.css
   Get-ChildItem -Recurse src -Filter *.bak | Remove-Item
   ```
   Why: `phone.css` and `phonehome.css` were merged into `mobile.css` and are no longer loaded (leaving them is harmless but confusing). The `.bak` files are old backups nobody uses.
3. Restart the website (`npm run dev` in the project folder) and hard-refresh the browser (Ctrl+F5).

## What changed (and what did not)
**Nothing should look different.** That is the whole point of a cleanup stage.
1. **Three phone stylesheets became one.** `mobile.css`, `phone.css` and `phonehome.css` (1,071 lines, stacked on top of each other) are now one file, `src/styles/mobile.css`, with three labelled sections in the same order, so the rules win in the same way as before. `redesign.css` now loads: shell, dash, auth, nav, mobile, utilities.
2. **502 repeated inline styles became 126 named utility classes** in the new `src/styles/utilities.css` (for example `style={{ marginTop: 10 }}` became `className="u-mt-10"`, and `color: var(--text-muted)` became `u-c-text-muted`). Inline styles left in the code: 505 (was 1,007). The rest are either computed from data (colours, widths from a number) or one-offs.
3. **34 dead CSS rules removed** (for classes that exist nowhere in the code, such as `.ticker-card`, `.position-pill`, `.ph-notice`).
4. **Tidy-ups:** 11 unused imports removed, the blank imports at the top of `AdminBusinessSettings.jsx` cleaned, 8 stray `.bak` files left out of the project.

## How it was proven
- 158 screenshots (public, client and admin pages, light and dark, desktop and phone width, plus all 16 Business Settings dialogs) taken before and after and compared pixel by pixel.
- Then, because live prices make pixels wobble, every element on 90 views was compared by position, size and 30 computed style properties: 83 views identical, the other 7 (Markets and dashboards) differ only by a fraction of a pixel in the width of live price text.

## From now on (house rules for styles)
- A new style goes in a **class** in the page's own CSS, not in `style={{ }}`. Inline style is only for values that come from data (a bar width, a coloured dot).
- For a quick one-off (margin, colour, text-align) look in `src/styles/utilities.css` first and reuse a `u-*` class.
- **`!important` is only allowed in `utilities.css`.** Those classes use it on purpose so they win exactly like the inline style they replaced. Everywhere else it stays at zero.
- Everything for small screens goes in `src/styles/mobile.css`: section A (the phone kit), B (overlays, card separation) or C (page-specific phone rules).

## Test checklist (5 minutes)
1. Open the site in Chrome, press F12, then the phone icon (device toolbar), pick "iPhone 14 Pro". Walk through Home, Login, Dashboard, Balance, Sessions, Transactions, Settings.
2. Admin: Clients, one client's page, Business Settings (open 4 or 5 dialogs), Case Resolutions.
3. Switch to dark mode and look at Dashboard and Balance.
4. If anything looks even slightly different, send me the page name plus a screenshot and I will trace it.

## Honest limits
- 505 inline styles remain: 199 are computed from data (correct to keep inline), about 250 are one-offs used once, and 52 sit on components that do not accept a `className`.
- Dead-rule removal only touches classes that never appear in the code. A class that is only ever added by text typed into admin-editable pages (Help, Terms) would not be seen by the scan; none were found.
- The utilities use `!important` by design (see the rules above).
- Next up: Stage 45 (pick a support case instead of typing it), Stage 46 (randomized IDs and the XM prefix for existing accounts), then the mobile redesign pass on the single phone file.
