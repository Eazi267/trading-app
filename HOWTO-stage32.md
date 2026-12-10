# Stage 32 — server-side scenarios (+ the two earlier fixes)

## What this does
Scenarios used to live only in your admin browser, so the console, the client's balance and the settlement could
each show a different price. Now the SERVER owns them: it moves the prices every 2 seconds (even with no page open),
saves them so a restart doesn't lose them, and uses the SAME price for live value, opening and closing positions and
final settlement. Every apply/reset is written to the audit log. A session's scenarios end when it closes.

Who it can affect is set by SCENARIOS_SCOPE in server\.env:
  all  = every account (test phase, default while developing)
  demo = generated demo clients only
  off  = switched off
BEFORE connecting real money, set it to demo or off. In production it defaults to demo if unset.

Also included: trading console scenario banner fix, Business Settings "ID letters" fix.

## Steps (inside C:\Dev\trading-app)
1. Unzip over your project (say yes to replace). New files: server\sql\028_session_scenarios.sql,
   server\src\services\scenarioEngine.js, server\src\routes\scenarios.js.
2. Stop the server, then in the server folder run:  npm run migrate   (should say "apply 028_session_scenarios.sql")
3. Start the server (npm run dev) and the site. Hard refresh the browser (Ctrl+Shift+R).
4. Test: Admin > Generate demo clients (if you have none), give one a session, open Scenario Control, pick it, Apply.
   Watch the Trading Console: live value, banner and prices now agree, and survive a page refresh / second browser.
5. Commit and push:  git add -A  /  git commit -m "Stage 32 server-side scenarios"  /  git push
