# Sign in with a user id (local testing only)

**What this is:** the old "type the client's user id into the password box" login, back as a switch for testing on your own computer. It is OFF until you turn it on, and it can never run on a live site.

**Why it was missing:** the real server never had it. On a live site anyone who learned a user id (admins see all of them, clients see their own in Settings) would get in with no password. So the version here is locked down (see "The locks" below).

## Steps

1. **Copy the files.** Unzip, then drag the `server` folder onto `C:\Dev\trading-app\server` and choose Replace. Five files change: `src/utils/devUidLogin.js` (new), `src/routes/auth.js`, `src/index.js`, `.env.example`, `README.md`. No `npm install`, no migration.
2. **Switch it on.** Open `server\.env` and add a line: `DEV_UID_LOGIN=1`. *Why: `.env` only lives on your computer (it is in `.gitignore`), so the switch can't travel to a host by accident.*
3. **Restart the server** (`Ctrl+C`, then `npm run dev` in `server`; with `--watch` it restarts by itself). You should see: `DEV_UID_LOGIN is ON: ...`. *Why: a loud warning so you never forget it is on.*
4. **Sign in.** Email = the client's email. Password box = their user id (`PU-C-....`, shown on the client's admin page and in their own Settings). Capitals, dashes and spaces don't matter.
5. **Check the record.** Admin -> Audit log shows an entry `dev_uid_login_used` for each use. *Why: every way into an account gets logged.*
6. **Switch it off** whenever you like: delete the line (or `DEV_UID_LOGIN=0`) and restart.

## The locks (all must hold, otherwise the id is refused like a wrong password)

- Only if `DEV_UID_LOGIN` is on. **The server refuses to start** if it is on while `NODE_ENV=production` or a host such as Render, Railway, Fly, Heroku, Cloud Run, Vercel, AWS or Kubernetes is detected. Never put it in a host's variables.
- **Client accounts only.** An admin account can never be entered this way.
- The visitor must be on **this computer or your home network** (every address in the request chain: 127.x, 10.x, 172.16-31.x, 192.168.x). Your dev server and a phone on your Wi-Fi work; the internet, public tunnels (ngrok, a "public" VS Code port) and hosting proxies don't. Still, don't leave it on while sharing a public tunnel.
- The id replaces the **password only**: two-factor still asks for its code, deactivated accounts are still refused, and the login limit (10 tries per 15 minutes) still applies. If you hit "Too many login attempts", wait or restart the server.

## Also fixed
- `README.md` had a duplicated "Email codes (Batch 18)" section with an old Resend-only table (my mistake in Stage 53). Removed; the current one stays.

## Tested
- Server: 110 checks (switch off by default, accepted forms, wrong ids, admins refused, two-factor and deactivated accounts, forwarding headers, audit log, refusing to start on production / Render / Railway / Fly). Older suites: no regressions (`_t45` still shows its known state-dependent miss in a chain; it passes alone).
- Browser: 6 checks on the real login page, direct and through the dev server's proxy, desktop and phone width.
- Not done: a physical phone on real Wi-Fi (I could only emulate the address in the forwarding header), and never against a real host.

## Before going live
Add to your go-live checklist: **no `DEV_UID_LOGIN` anywhere** (the server will stop you anyway). Say "go-live checklist" for the full list.
