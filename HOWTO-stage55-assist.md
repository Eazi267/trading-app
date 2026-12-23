# Stage 55: Assist mode (help a client with their own key, every step shown to them, and they can dispute it)

**What this is:** an upgrade to "Sign in as this client". Stage 54 was *view only*. Stage 55 adds a second way in, **Assist**, for the case you described: a client who cannot do something alone (bind a withdrawal wallet, record a deposit they already sent offsite, request a withdrawal) and a **Super Admin** doing it with them.

**Why it is built this way (the teaching bit):** when someone acts inside another person's account, three things must be true or it stops being trustworthy:
1. **The client agreed.** So the *client* makes a one-time **support access key** in their own Settings and reads it to you on a call. No key, no assist. (The key is consent, like handing over a permission slip.)
2. **It is never hidden.** Everything you do is logged under *your* name (not the client's), and the client sees it labelled **Recorded by support** in their transaction history, in Settings, in a notification and an email.
3. **The client can undo the damage.** They can dispute one request, or **report the whole visit**.

## Steps

1. **Stop the server** (`Ctrl+C` in its terminal).
2. **Copy the files.** Unzip, drag the `server` folder onto `C:\Dev\trading-app\server` and the `src` folder onto `C:\Dev\trading-app\src`, Replace each time. *Why: the zip holds only the files that changed.*
3. **Install packages.** In a terminal inside `C:\Dev\trading-app\server` run `npm install`. *Why: this zip includes `package.json`, which lists `nodemailer`. This also fixes the "Cannot find package 'nodemailer'" crash you saw (the Stage 53 zip forgot to include that list, my mistake). The mailer now also gives a friendly message instead of crashing if the package is ever missing.*
4. **Add the database changes.** Still in `server`, run `npm run migrate`. It should say it applied `039_assist_mode.sql`. *Why: new table for the keys, and new columns to remember which visit and which admin recorded what.*
5. **Start the server** (`npm run dev`). The website reloads by itself.

## Try it (about 5 minutes)

1. **As a client** (for example a test client): Settings -> **Support access key** -> *Create a key* -> type your password. A key like `PSK-7KQ2-M9XA-4HDT` appears **once**. Copy it.
2. **As a Super Admin** (another browser or a private window): Clients -> open that client -> **Sign in as client** -> choose **Assist with their key**. Write a reason, paste the key, type **your own** password.
3. You land on the client's Dashboard with a **red bar**: "Assisting <name>", an **Assist** pill and **Finish**. There is **no countdown**.
4. In the client's own screens: Settings -> bind a wallet, or record a deposit. No email code is asked (the key is the consent). Try something else, like changing the password or email: it is refused with a plain message.
5. Press **Finish**. You are back on the client's admin page. The key is used up.
6. **Back as the client:** you now have a notification and an email ("Support opened your account"). Transaction History shows a red **Recorded by support** tag; open that row and you get **I did not agree to this**. Settings -> Support access key lists the visit and **what support did**, with **Report this visit**. The wallet card says **Saved by support** and when withdrawals to it open.
7. **As another admin:** Transactions shows the same tag. Only a **different** admin can approve what a support admin recorded.

## The rules built in

- **Who:** only a signed-in Super Admin (the same ones who can manage admins), with their **own password** and a reason every time. Clients only, never admin accounts or closed accounts.
- **The key:** `PSK-XXXX-XXXX-XXXX`, shown once, works **once**, one live key per client (making a new one cancels the old). Only a fingerprint is stored, so even you (or a stolen database) cannot read it back. By default a key waits until it is used or cancelled; set `SUPPORT_KEY_EXPIRE_DAYS=7` in `server\.env` if you want it to expire.
- **What assist can do, and nothing else:** bind the client's withdrawal wallet, record a deposit, request a withdrawal, attach payment proof. Everything else (password, email, 2FA, profile, sessions, settings) is refused. The list lives in one file, `utils/assistRules.js`.
- **Two people for money:** what you record must be **approved by a different admin** (the same rule applies in Case Resolutions). If you are testing alone, add `ASSIST_ALLOW_SELF_APPROVAL=1` to `server\.env`, and remove it afterwards.
- **Wallet waiting time:** a wallet saved in assist cannot be withdrawn to for **24 hours** (`ASSIST_WALLET_HOLD_HOURS`, `0` = none). *Why: if someone pressured the client into giving the key, a stranger's address cannot be cashed out of immediately, which gives the client time to notice the email and report it.*
- **No countdown.** The visit ends when you press **Finish**, after **30 minutes with no activity** (`ASSIST_IDLE_MINUTES`, 5 to 240), or at a 12-hour backstop. The banner checks every minute, so if it was ended elsewhere it leaves by itself.
- **The client is told**, in the website and by email, when the key is used and when a wallet is saved for them.
- **Audit:** `assist_started`, `assist_ended`, `assist_denied` (wrong key or password), `deposit_recorded_by_support`, `withdrawal_requested_by_support`, `support_key_created`, `support_key_revoked`, `assist_visit_disputed`. Support actions carry `viaAssist` and `onBehalfOf`. No key or password is ever written to the log.

## Disputes

- **One request:** open it from history -> **I did not agree to this** (reason already chosen) -> **Send to support**. If it is still pending it is **cancelled automatically**, and a support case opens with it attached.
- **The whole visit:** Settings -> Support access key -> the visit -> **Report this visit**. It ends the visit if still open, cancels everything support typed in that is still waiting, **freezes** a wallet saved in that visit (withdrawals to it paused), opens a support case listing everything done and asking for a **different** admin, and notifies the admins.
- **What it cannot do:** it never undoes money a second admin already approved. That goes to a person through the case. To unfreeze a wallet, an admin unbinds it from the client's page (the existing tool); the client then binds again.

## Good to know

- Two Super Admin accounts are enough to try everything: one assists, a Finance or other Super Admin approves.
- The old **view only** option is unchanged (30 minutes, nothing can change).
- Nothing here moves real money. Deposits and withdrawals are still records that an admin approves.

## Tested
- Server: 136 checks (key lifecycle and one-use, every refusal reason, allowed actions with the email code switched on, everything else refused, audit credited to the admin, wallet waiting time, two-person approval, idle end and heartbeat, disputing a request and a whole visit, case and notifications, no secrets in logs, limits).
- Browser (production build): 41 checks, desktop and phone width: the client makes a key; the dialog offers both modes; wrong key stays in the dialog; red banner with no countdown; wallet saved with no code box; tag in the client's history and in the admin's list; recording admin cannot approve; Finish returns; key cannot be reused; client sees notifications, what support did, the dispute and the visit report; wallet then shows "under review".
- Older suites (Stages 43 to 54, user-id shortcut, email system): no regressions. Two need a freshly reset database, as before.
- Not done: a real phone on your Wi-Fi, a real host, real email delivery.

## Before going live (go-live checklist)
This gives staff a way to act in client accounts, so add: **review who is a Super Admin and that each has two-factor on; keep at least two Super Admins so the approval rule can work; look at `assist_started` and `assist_visit_disputed` in the audit log regularly; leave the 24-hour wallet wait on; never put `ASSIST_ALLOW_SELF_APPROVAL=1` on a real host.** Say "go-live checklist" for the full list.
