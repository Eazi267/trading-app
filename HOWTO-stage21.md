# Stage 21 — Chart overhaul, button fix, compact sessions, notification links

No database migration. Copy the files over and restart the site (and server). Nothing changes in the database.

## 1. Charts that look like an exchange
- Candles are now built per **time interval** (15s / 30s / 1m / 5m), not "every N price changes". Each candle opens exactly where the previous one closed, so the chart flows with no gaps.
- Even spacing, one consistent candle width, 1px wicks, green up / red down.
- Round price steps on the right, a time axis along the bottom, a last-price line and tag that turns green or red with the direction.
- Hover (or touch and drag) shows a crosshair and an **O / H / L / C** readout, as on Bybit and Binance.
- The line chart follows every recorded price with straight segments, round axis ticks and a time axis.
- Price history is kept for about an hour (1,200 points) instead of 7 minutes.
- Honest limits: the chart only draws prices the site actually recorded. It starts empty after a page reload and fills as time passes. A feed that does not move shows flat candles. Nothing is invented to fill gaps. Making history survive reloads needs the server to store prices, which is a good next step.

## 2. Deposit/Withdraw button
- **Copy details** removed. **Copy address** stays.
- Cause of the "floating": the click ripple sets `position: relative` on the button, and an old leftover `bottom: 100px` then pushed it up over the fields above. The leftover offset is gone, and the hover lift no longer sticks after a tap on phones.

## 3. Trading sessions on phones
Admin client page: the start-session form stacks inside the screen (the long tier name is cut with …), and each session is a compact card: tier + status, amount + leverage, started, result, then its buttons.

## 4. Verification image on the admin page
Real uploads do show (tested). "No image on file" appeared because that client was a **generated demo client**: its verification is sample data and no document was ever uploaded. The page now says so in plain words instead of a red error.

## 5. Notifications
Tap a notification and it opens what it is about: support case, client page, transaction history, sessions, referral, balance. Ones with no page expand in place to show the full text. Works in the bell menu and on the Notifications page, for clients and admins.

## 6. Colour scheme on desktop
The editor is now a wide two-column dialog: previews and "Who sees it" stay in view on the left, palettes scroll on the right. The inner scroll box is gone, and the page behind no longer scrolls while any dialog is open.

## Also
Money figures never break across lines; they shrink to fit instead.
