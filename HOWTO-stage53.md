# Stage 53: real email (welcome + support + history), guided provider set-up, browser tab titles

## What you get
1. **Email provider set-up that you can follow step by step** (Gmail for testing, Brevo for launch), with a status light and a **"Send test email to me"** button. Business Settings → **Email settings**.
2. **Welcome email** sent when someone signs up (reword it or switch it off).
3. **Support emails** from a client's **Contact** tab: *we received your request*, *reply to a case*, *we need more information*, *your case is resolved*, and a *custom support message*. Each can be **previewed** before sending.
4. **Sent emails** page (admin menu, replaces the old simulated "Email Outbox"): every email sent to a client, with search, filters, the full text, the result and the reason if it failed.
5. **Browser tab titles** now work (see "What are page titles?" at the bottom).

## Apply it (about 10 minutes)
1. Stop the server and the website if they are running (Ctrl+C in each terminal).
2. Unzip. **Replace** your `src` folder with the one in the zip ("Replace all"). Copy the files inside the zip's `server` folder over your `server` folder the same way (they only add or replace these files: `src/index.js`, `src/utils/mailer.js`, `src/utils/emailTemplates.js` (new), `src/utils/clientEmails.js`, `src/routes/clientEmail.js`, `src/routes/adminControls.js`, `src/routes/auth.js`, `sql/037_email_history.sql` (new), `.env.example`, `README.md`).
3. In PowerShell:
   ```
   cd C:\Dev\trading-app\server
   npm install nodemailer
   npm run migrate
   ```
   *Why:* `nodemailer` is the small library that talks to Gmail/Brevo. `migrate` adds the new history columns (it only adds; nothing is lost).
4. Start the server (`npm run dev`) and the website as usual.
5. Until you connect a provider, nothing breaks: emails are written to the server window (test mode) and the Sent emails page says so.

## Connect a mail provider (do this once)
You can follow the same steps inside the website: **Business Settings → Email settings → "Step-by-step: connect a mail provider"**.

**Why a provider?** A website cannot send email by itself. A provider is the post office: your server hands it the letter, it delivers it.

### Option A: Gmail (fast, for testing only)
Free, about 500 emails a day, and the sender is your Gmail address. Use a Gmail account made just for this.
1. In that Gmail account: **Google Account → Security → turn on 2-Step Verification** (Google only offers app passwords after this).
2. Go to `myaccount.google.com/apppasswords`, name it after your site, press **Create**, copy the 16-letter password (shown once).
3. Open `server\.env` in VS Code and add (your own address and password, no spaces in the password):
   ```
   EMAIL_PROVIDER=smtp
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=yourname@gmail.com
   SMTP_PASS=the16letterapppassword
   EMAIL_FROM=Your Site <yourname@gmail.com>
   ```
4. Stop and restart the server (it only reads `.env` when it starts).
5. Open Business Settings → Email settings. The card should turn **green**. Press **Send test email to me** and check your inbox (and spam).

### Option B: Brevo (recommended before real clients)
Free plan, better delivery, sends from your own address.
1. Create a free account at `brevo.com`.
2. Add and confirm a **sender** (the address clients will see, e.g. `support@yourdomain.com`; Brevo emails that address a link). Menu: *Senders, Domains & Dedicated IPs*. (Menu names can move; search Brevo's help for "add a sender" if you cannot find it.)
3. Open `app.brevo.com/settings/keys/smtp`, **SMTP** tab. Copy the **Login** and press **Generate a new SMTP key** (use this key, not an API key).
4. In `server\.env`:
   ```
   EMAIL_PROVIDER=smtp
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_USER=the login Brevo shows
   SMTP_PASS=the SMTP key
   EMAIL_FROM=Your Site <support@yourdomain.com>
   ```
   `EMAIL_FROM` must be the sender you confirmed in step 2.
5. Restart the server, then press **Send test email to me**.
6. Once you own a domain: **authenticate the domain** in Brevo (it shows a few DNS records, SPF / DKIM / DMARC, to add where you bought the domain). Without that many inboxes put your emails in spam.

### Resend (also supported)
`EMAIL_PROVIDER=resend`, `RESEND_API_KEY=...`, `EMAIL_FROM=...`. Needs a domain you own and have verified. Same as before.

### Golden rules
- The password/key lives **only** in `server\.env`. Never paste it into the website, a chat, or GitHub. (`.env` is already ignored by git; keep it that way.)
- The sender **address** is fixed in `.env`; admins can only change the **name** shown and the **reply-to** address.
- If it leaks: delete that app password / SMTP key at the provider and make a new one.

### If the test fails, the red message tells you what to check
| Message says | Fix |
|---|---|
| username or password was not accepted | `SMTP_USER` / `SMTP_PASS` wrong. Gmail: use the 16-letter app password, not your normal password. Brevo: use the SMTP key |
| Could not reach the mail server | `SMTP_HOST` or `SMTP_PORT` wrong, or your network blocks it. Use port 587 |
| does not accept this sender address | `EMAIL_FROM` is not a verified sender at the provider |
| "missing" list on the status card | those lines are not in `.env` yet (names only are shown, never values) |

## How each part behaves
- **Welcome email:** sent once, right after sign-up. A mail problem never blocks the sign-up. Switch it off or reword it in Email settings. It is in the history. Verification / reset / confirmation **codes** are separate emails and are **never** stored in the history (their text is secret).
- **Support emails (support permission):** Contact tab → *Email this client* → pick a support type → pick **one of this client's cases** → type your message → **Preview** → **Send email**. Only what you type is used; internal case notes are never copied in. The subject carries the case reference. "Custom support message" needs no case. Support emails end with the signature set in Email settings.
- **Deposit / withdrawal confirmations and custom messages:** same as before (finance permission / finance or support), now in the same branded frame.
- **Brakes:** at most 10 manual emails per client per hour and 60 per admin per hour.
- **Wording:** fill-in words are `{{name}} {{brand}} {{email}} {{case}} {{message}}`. A made-up one (like `{{password}}`) is refused with a plain message. Everything inserted is escaped, so a client named `<script>` cannot put code into an email.
- **Sent emails page:** who can open it: super admins, finance and support staff (trading-only admins and clients cannot). Staff see the result (sent / failed / test mode / not sent), the reason if it failed, who sent it, and the support case.
- **Audit log:** every manual email (`client_email_sent`, with template and case), every wording change (`email_templates_updated`, listing what changed) and every test email (`email_test_sent`) is recorded.
- Admin pages are not translated (as agreed). The welcome and support emails are written by you, in the language you write them.

## Test checklist
1. Business Settings → Email settings → card is red/amber before set-up, **green** after. *Send test email to me* → email arrives.
2. Sign up a new test client → welcome email arrives. Sent emails shows it as **Welcome**.
3. Email settings → change the welcome subject, Save, sign up another test client → new wording used.
4. Turn the welcome email off, sign up again → no welcome email.
5. As a **support** admin: a client who has a support case → Contact tab → *Support: reply to a case* → choose the case → write → **Preview** (nothing is sent) → **Send email**. Check it arrived with the case reference.
6. As a **finance** admin: only deposit / withdrawal / custom message are offered (no support types).
7. Sent emails: search a client's name, filter **Failed**, open one to read the text.
8. Break it on purpose: change `SMTP_PASS` to something wrong, restart, press *Send test email* → red message in plain words; the failed attempt shows in Sent emails. Put it back and restart.
9. Browser tab: the front page tab shows your site name, `/login` shows "Log in · Your Site", an admin page shows "Sent emails · Admin · Your Site".

## What I tested
Server: `_t53` **143/143** against a local SMTP mail catcher (welcome at sign-up, switch off, rewording, sender name and reply-to headers, all four support types and custom, case belongs to the client, preview sends nothing, permissions for super/support/finance/trading/client/signed-out, hostile names and message markup escaped, header-injection attempt flattened, per-client and per-admin limits, failed sends recorded with a plain reason, history search / filters / pagination, no code ever stored, audit entries, wrong password / wrong host / half-filled set-up). Browser: `ui53` **64/64** (settings dialog, guide tabs, test button, saving and resetting wording, Contact tab for support and finance admins, Sent emails page, page titles, phone layout without sideways scroll). Regression: Stages 43–52 suites all still pass; build OK, 0 unused imports.

## Honest limits
- I tested against a **local mail catcher**, not Gmail or Brevo themselves (my workspace cannot reach them). The settings come from each provider's own documentation, but the first real send is yours: use *Send test email to me* and tell me the exact red message if it fails.
- No marketing / bulk emails on purpose (that is a different tool with unsubscribe rules).
- The welcome and support emails are English unless you write them in another language. Client-side pages stay translated.
- Emails are stored in the history with their text so staff can see what was sent. That is personal data about clients: decide how long to keep it before launch (I can add an automatic clean-up).
- The old simulated "Email Outbox" (browser-only) is gone. Old **welcome/sender** values saved in Company/Email settings before this stage were never used by the server and are no longer shown.

## Go-live reminders (email)
- Use a real sender on **your own domain** and set up **SPF, DKIM and DMARC** (Brevo shows the records). Gmail is for testing only.
- Keep `.env` secret; rotate the key if it ever appears anywhere.
- Watch the Sent emails page for failures; add bounce / complaint handling with your provider before sending at scale.
- Money-related emails (deposit / withdrawal) are confirmations written by staff. Nothing here moves money. The go-live checklist for real payments is unchanged: say "go-live checklist" when you want it.
- Your site name "XM Markets" is a real broker's name. Pick a name you own before launch (it appears in every email and in the browser tab).

## What are page titles?
The **page title** is the short text shown on the **browser tab**, in bookmarks, in the history list, and as the blue headline of your site in a Google result. The **page description** is the grey sentence under that headline. Before this stage your site always said "Pulse — Portfolio Management" on every tab, even when the site was called XM Markets, because the Company-info fields "Page title / Page description" were saved but nothing used them.
Now: front page tab = **Page title** from Business Settings → Company info (or the site name if empty); other pages show "Log in · Your Site", "Sent emails · Admin · Your Site" and so on; the description tag uses your Page description.
**One limit:** Google and chat apps (WhatsApp, Facebook, Telegram) read your site's raw HTML and do not run JavaScript, so link previews will show the fixed text in `index.html` until we add server-side tags at deployment (we will do that in the deployment guide).
