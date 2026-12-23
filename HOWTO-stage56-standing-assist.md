# Stage 56: standing Support access + exchange-style deposit and withdrawal views

**Needs Stage 55 applied first** (this builds on its files and database changes).

## What changed, and why

**1. Assist is now a standing permission the client keeps in Settings (replaces the one-time key).**
You were right that a key read out on every call does not work when the client is asleep, in another time zone, or does not want the technical side. Now:
- The client opens Settings > Security > **Support access** and presses **Turn on support access** (needs their password). Like binding a wallet, it stays until they change it.
- **One key per account at a time.** It has a 4-character ID (for example `7KQ2`) shown in Settings, in the audit log and in every notice, so the client can tell which permission was used. **Reset key** gives a new ID and kills the old one at once. **Turn off** switches it off. Both end any visit that is open.
- A Super Admin opens the client page > **Sign in as client** > **Assist**, writes a reason (**the client sees it**) and types their **own** password. No key to type. If the client has it off, Assist is greyed out and says so.
- The client is told **every time** (website + email) with the admin's name, the reason and the key ID. Settings shows **who used it last**, every visit, its reason and exactly what support did, and **Report this visit**.
- Reporting a visit now also **switches support access off** (the client can switch it on again later).
- **View only** is unchanged.

**Why there is no secret text any more (the teaching bit):** a secret only protects you if the person *holding* it has to be present to use it. When support must be able to act while the client sleeps, the platform has to hold the permission, so a typed key would only be decoration. The protection comes from the other layers, and they are all still on: only Super Admins, their own password plus a written reason every time, a **second admin must approve** anything involving money, withdrawals only go to the client's **own bound wallet**, a wallet bound by support **waits 24 hours**, the client is **told each time**, everything is **marked "Recorded by support"**, and the client can **dispute, reset or turn off** at any moment.

**2. Deposits and withdrawals in the style of an exchange.** Bybit's own help page lists these fields and status words, so I followed them:
- **History rows**: grouped by day (Today, Yesterday, date), a coin and network line (`USDT · TRC20`), the amount on the right, and a status in plain words: **Completed**, **Under review**, **Awaiting proof**, **Rejected**.
- **Detail sheet**: icon, big signed amount (`+$250.00`), status chip, a **progress track** (Submitted > Proof received > Under review > Credited, or Requested > Under review > Completed for withdrawals, with times), then a Details card: **Coin, Network, Address or TxID/reference (copy buttons), Order No., Time**. The "Recorded by support" note, dispute, appeal, proof and (admin) reverse sections are all still there.
- The stored status (pending / approved / rejected) did not change, only the words shown.
- Not copied because the data does not exist here: block-explorer links, network fees, on-chain confirmations. Deposits and withdrawals are records an admin approves (nothing moves real money).

## Steps

1. **Stop the server** (`Ctrl+C`).
2. **Copy the files.** Unzip, drag `server` onto `C:\Dev\trading-app\server` and `src` onto `C:\Dev\trading-app\src`, Replace each time.
3. **Update the database.** In a terminal in `C:\Dev\trading-app\server` run `npm run migrate`. It should apply `040_assist_standing.sql`. *Why: the key no longer stores a hash, and each permission now remembers who used it and when. It also cancels any one-time key made under Stage 55, so nobody has support access switched on by accident; clients simply switch it on if they want it.*
4. **Start the server** (`npm run dev`).

## Try it (5 minutes)

1. As a client: Settings > Security > **Support access** says OFF. Press **Turn on support access**, enter the password. It says ON with a key ID.
2. As a Super Admin (private window): client page > Sign in as client > **Assist**. It says "Support access is ON (key 7KQ2)". Write a reason such as *Session ended overnight, withdrawal needed*, type your password, press Start.
3. Red banner, no countdown. In the client's Settings bind a wallet, or record a deposit. Press **Finish**.
4. As the client: notification and email with your reason; Settings shows "Last used by ...", the visit, the reason and what support did; the transaction shows **Recorded by support**; open it for the new detail sheet. Press **Reset key** and watch the visit list note it ends open visits.
5. Start Assist again as the admin **with no new key**. That is the standing part.
6. Withdrawals: a different admin must approve what you request. At night that means a second admin must be awake, or the request waits until morning. To test alone use `ASSIST_ALLOW_SELF_APPROVAL=1` in `server\.env`, then remove it.

## Settings (all optional, `server\.env`)
- `SUPPORT_KEY_EXPIRE_DAYS` (default 0 = stays on until the client turns it off). On a live site I would set `180`, so clients re-confirm twice a year.
- `ASSIST_IDLE_MINUTES` (30), `ASSIST_WALLET_HOLD_HOURS` (24), `ASSIST_ALLOW_SELF_APPROVAL` (0, never on a real host).
- Removed: `SUPPORT_KEY_PEPPER` (nothing secret is stored any more).

## Tested
- Server: 147 checks (on / reset / off, one live key, status for the admin dialog, refusals, multi-use across visits, last-used and reason shown to the client, reset and turn-off end open visits, report switches it off, the rest of the Stage 55 rules).
- Browser (production build, desktop and phone width): 61 checks, including the new list, detail sheet, progress track, copy rows.
- Regressions Stages 43 to 54, user-id shortcut, email system, MFA: all pass (two suites still need a freshly reset database, as before).
- Not done: a real phone, a real host, real email delivery.

## Before going live (go-live checklist)
Standing access makes this more important: **review who is a Super Admin and that each has two-factor on; keep at least two Super Admins; watch `assist_started`, `assist_visit_disputed` and `support_key_reset` in the audit log; keep the 24-hour wallet wait; consider `SUPPORT_KEY_EXPIRE_DAYS=180`; never set `ASSIST_ALLOW_SELF_APPROVAL=1` on a real host.**
