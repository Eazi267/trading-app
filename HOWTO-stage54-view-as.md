# Stage 54: Sign in as this client (view only, Super Admin)

**What this is:** a button on a client's admin page that lets a **Super Admin** look at the client's account exactly as the client sees it, so you can help someone who is stuck. It is a *look*, not a login as the client: nothing can be changed while you are in there.

**Why view only (and not "act as the client"):** if an admin could press buttons inside a client's account, every action would look like the client did it, the client's email codes would be skipped, and a dishonest admin could move money with nobody the wiser. Looking is enough to understand the problem; anything that changes money or security goes through **Case Resolutions** (reason, approval, audit trail), which already exists for that.

## Steps

1. **Copy the files.** Unzip, then drag the `server` folder onto `C:\Dev\trading-app\server` and the `src` folder onto `C:\Dev\trading-app\src`, choosing Replace each time. *Why: the zip only holds the files that changed.* (It also carries `devUidLogin.js` from the user-id patch, so it works whether or not you applied that zip.)
2. **Add the database table.** In a terminal inside `C:\Dev\trading-app\server`, run `npm run migrate`. It should say it applied `038_view_as.sql`. *Why: the look needs its own table to record who looked at whom, and when it ends.*
3. **Restart the server** (`Ctrl+C`, then `npm run dev`). The website (`npm run dev` in the main folder) reloads by itself.
4. **Try it.** Sign in as a **Super Admin** -> Clients -> open any client. Next to "Resolve a case" there is **Sign in as client**.
   - Write a reason (for example "Client cannot find where to bind a wallet") and type **your own** password. *Why: the reason goes in the audit log; your password proves it is really you at the screen.*
   - You land on the client's Dashboard with an **amber bar** at the top: who you are viewing, "view only", a countdown (30:00) and **Back to admin**.
   - Click around: Investments, Balance, Settings and so on all show what the client sees. Try a change (save a setting, start a session): you get "View only: ... nothing can be changed".
   - Press **Back to admin** (or wait for the countdown to hit 0). You return to the client's admin page.
5. **Check the record.** Admin -> Audit log shows `view_as_started` (with your reason), and `view_as_ended` (how it ended: exit, expired, replaced or signed out). A wrong password or a closed account is logged as `view_as_denied`.
6. **Other admins:** Support, Finance and Trading admins do **not** see the button (only accounts that can manage admins do).

## The rules built in

- Super Admin only (server checks it, not just the button). Clients only, never admin accounts, never closed accounts.
- **View only** for everything: any request that changes data is refused in one central place, so future features are locked automatically.
- **30 minutes**, then it ends by itself. Start again if you need longer. 15 starts per admin per hour.
- Needs a reason and your own password every time. Wrong passwords are logged and count toward the limit.
- Held in its own HttpOnly cookie that only works together with *your* admin login. Signing out, a password change or signing in again ends it. Starting a look at another client ends the first one.
- Nothing secret is written to the audit log (no password, no look id).

## Small extra: server check interval

The server checks for finished trading sessions every 5 seconds. You can now change that without touching code: in `server\.env` add `SESSION_SWEEP_SECONDS=15` (any number from 1 to 60) and restart. **Honest note:** a session settles at the price the server has *when it notices*, so a longer wait lets the result drift slightly. And it does not make Render's free plan usable: free web services go to sleep after 15 minutes without visitors, and while asleep nothing settles. On Render's paid plan (always on) leave it at 5. It is only worth raising on a host that bills database activity.

## Tested
- Server: 93 checks (permissions, validation, refusals logged, admins and closed accounts refused, cookie flags, reads allowed, ten different change routes refused with nothing changed, view tied to one admin, expiry both on request and in the background, logout, new login, token change, no secrets in the log, start limit).
- Browser (developer server and the production build): 28 checks, desktop and phone width: only Super Admin sees the button; the dialog asks for reason and password; banner pinned above the top bar and side menu; countdown ticks and uses the *server's* seconds (a wrong computer clock cannot cheat it); ten client pages open with no change attempts; a change is refused with a plain message; Back to admin returns to the client's page; at zero it leaves by itself and logs "expired".
- Older suites (49, 43, 45, 48, 51, 52, 53, user-id shortcut): no regressions. (Two of them need a freshly reset database to pass, as before.)
- Not done: a real phone on your Wi-Fi, a real host.

## Before going live
This gives staff a way into client accounts (view only), so add to your go-live checklist: **review who is a Super Admin, make sure each one has two-factor on, and check the audit log for `view_as_started` now and then**. Say "go-live checklist" for the full list.
