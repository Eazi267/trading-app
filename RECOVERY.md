# Pulse — restoring everything on the new laptop (Windows)

**What was lost / what survived**
- GitHub (`Eazi267/trading-app`) holds your code only up to **stage 15** (last push 2 Nov). Stages 16–31 were never pushed — they existed only on the old computer/my workspace.
- This zip (`pulse-full-recovered.zip`) is the **complete current project** (GitHub + stages 16–31 applied in order). I rebuilt it, ran all 27 database migrations from scratch, started the API, and built the frontend successfully.
- Not recoverable: your old local database (test clients/transactions), old `.env` files, `node_modules`. All can be recreated in minutes (below). The old `.env` secrets should be treated as compromised anyway — you will generate new ones.

## Step 1 — Install the tools (one-time, in this order)
| Tool | Get it | Why |
|---|---|---|
| Git | git-scm.com/download/win (accept defaults) | version control, talks to GitHub |
| Node.js **LTS** | nodejs.org | runs the frontend build and the API |
| PostgreSQL 16 | postgresql.org/download/windows (remember the password you set for user `postgres`; keep port 5432) | the database |
| VS Code | code.visualstudio.com | editor |

Check in a new PowerShell window: `git --version`, `node -v`, `npm -v` — each should print a version.

## Step 2 — Get your code
1. `cd $HOME\Documents` then `git clone https://github.com/Eazi267/trading-app.git`  (this brings the history up to stage 15).
2. Unzip `pulse-full-recovered.zip` **on top of** the `trading-app` folder (choose "Replace all"). Then delete the four files removed in Stage 31 if they linger: `src\pages\Portfolio.jsx`, `src\pages\Watchlist.jsx`, `src\services\coingecko.js`, `src\config\tradingMode.js`.
3. `cd trading-app` then `git status` — you'll see many changed files. That's stages 16–31.
4. Save it to GitHub **first**, before anything else:
   ```
   git add -A
   git commit -m "Restore stages 16-31 after drive failure"
   ```
   (Do not push yet — do Step 5 first.)

## Step 3 — Create the database
1. Open "SQL Shell (psql)" from the Start menu, log in as `postgres`, run: `CREATE DATABASE pulse;` then `\q`.
2. `cd server` then `copy .env.example .env` and open `.env` in VS Code. Fill in:
   - `DATABASE_URL=postgresql://postgres:YOURPASSWORD@localhost:5432/pulse`
   - `JWT_SECRET=` a NEW random value: run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and paste the result.
   - Do the same (different value) for the 2FA encryption key and the KYC image key variables listed in `.env.example`.
   - `PORT=4000`, `CORS_ORIGIN=http://localhost:5173`.
3. `npm install` then `npm run migrate` (creates all tables — you should see `apply 001…` through `027…` and "Migrations up to date").

## Step 4 — Run it
- Terminal 1 (inside `server`): `npm run dev`  → "Pulse API listening on :4000".
- Terminal 2 (project root): `npm install`, then create `.env` containing `VITE_API_URL=http://localhost:4000`, then `npm run dev` → open the URL it prints.
- Sign up in the site, then make yourself admin: in `server` run `node promote.js you@example.com`.

## Step 5 — Secure and push (do this order)
1. GitHub → repo **Settings → General → Danger zone → Change visibility → Private**.
2. Rotate every secret that was in the old `.env` (new JWT/2FA/KYC keys as above; new database password; any Resend/API keys you had created).
3. `git push origin main`. Your stages 16–31 are now safely on GitHub.
4. From now on: commit and push after every working session — `git add -A && git commit -m "what changed" && git push`. Consider an external backup (a second USB/cloud copy) of the project folder too.

## If something fails
- `git`/`node` "not recognized" → close and reopen PowerShell after installing.
- `password authentication failed` → the password in `DATABASE_URL` doesn't match the one you set for `postgres`.
- `Port 5432 in use` → another Postgres is running; reuse it or change the port.
- Anything else: paste the exact error to me.
