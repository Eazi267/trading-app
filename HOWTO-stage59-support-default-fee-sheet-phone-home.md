# Stage 59: support access on for new accounts, a Fee balance that opens, a calmer phone home page, and the old fonts back

**Needs Stage 58 applied first** (some files below also contain Stage 57 and 58 changes). Database change: **none**. Server restart: **yes** (three server files). Anyone signed out: **no**.

## What changed, and why

**1. Support access starts ON for every NEW account (and clients can still change it)**
- When someone **signs up**, they now get one standing support key straight away (the same key from Stage 56: a 4-character ID, support can use it, every visit is shown to the client and marked "Recorded by support").
- They are told **three ways**, so it is never a surprise: a line on the **sign-up page** ("New accounts start with support access on... you can switch it off any time in Settings"), a **notification** in their account ("Support access is on for your account", opening Settings > Support access), and the **audit log** entry, which says it was the default (`how: default_for_new_account`), so nobody can mistake it for something the client chose.
- The client edits it themselves, as before: **Settings > Support access**: **Reset key** (new ID, the old one stops at once), or **Turn off**. Logging in again never turns it back on.
- **You can switch the default off.** Business Settings > **Other setup** > **"New accounts start with Support access on"**. When it is off, new accounts get nothing and the sign-up line disappears. Keys that clients already have are never removed by this switch.
- **Who it does NOT touch:** accounts that already exist (Alice, Bob and everyone else stay as they are), staff accounts you create, and clients made by the demo **Generate Clients** tool.
- Honest note: in Stage 56 I made support access something a client has to switch on **on purpose**, because it lets staff act inside their account. You chose to flip that default, so I made it as open as I could (the sign-up line, the notice, the audit label, one-tap off). If you ever offer this to real customers, **keep that disclosure** and keep **two or more Super Admins with 2-step verification**, since a support key is only as safe as the staff accounts that can use it.

**2. "Fee balance" now does something**
- On the **Balance** page, the red **Fee balance** card is a button. It shows a small line, "See what you owe and pay it >".
- Tap it and a **sheet** opens (a bottom sheet on a phone, with swipe-down to close): the **total owed**, each fee with its date and note, anything **already paid**, and the **discount countdown** where a discount is running.
- **Pay this fee** takes the client to the Deposit page with the amount already filled in (same route as before, so it still needs your approval like any deposit). If a fee payment is already waiting, the button says **Awaiting approval** and is off.
- The sheet only **shows** numbers that already exist. Opening it or pressing Pay changes no balance by itself (tested).
- The red notice on **Deposit / Withdraw** ("You have an outstanding fee") now links straight to this sheet (`/balance?fees=1`).

**3. The phone home page: one idea per screen**
You said it still looked jam-packed and did not pass information well. On a phone the page now says less, in bigger type, with more air:
- **Top:** headline, one sentence, the big **Open an account** button, one live price (still labelled with where it comes from). The button is on the first screen even on small phones.
- **Three plain lines** of benefits (your "hero points") under it, as simple text instead of a boxed checklist.
- **Tiers:** a row of **tabs** (Starter / Standard / Full Allocation); tap one and you see **one roomy card**: payout, session amount, duration, loss cap, and a full-width **Get started** button. Nothing is hidden behind a swipe.
- **Markets:** the first **three** with the price and its source label; **"See all 6 markets"** shows the rest.
- **Features:** a closed list, tap a row to read it. **How it works:** big numbered steps. **Common questions:** the first **four**, plus the Help centre link.
- **Removed on phones only:** the moving price strip, the four number tiles, the two floating chips and the extra price rows inside the hero. **The desktop page is unchanged** (it still has all of them).
- Every number and label is still real, and the wording is still yours: it all comes from **Business Settings > Front page**. The tab names are your **tier names**.
- Login and Sign up pages are untouched.

**4. The old fonts are back (hairline cards and soft corners stay)**
- Removed the serif headline font that Stage 57 added. Headings are **Sora** again and text is **Inter** again (numbers in prices stay in the monospace font, as before).
- **Kept** from the look layer: thin hairline card borders, soft (squircle) corners, soft shadows, the warm neutral colours, evenly balanced headline lines and aligned digits in tables.
- To drop **the whole look layer** too (colours, shadows, corners), delete the single line `@import './claude-look.css';` in `src/styles/redesign.css`. Nothing else depends on it.

The new texts are translated (French, Spanish, Portuguese, Arabic, Chinese). Admin pages stay English.

## Steps

1. **Stop the server** (`Ctrl+C`).
2. **Copy the files.** Unzip, drag `server` onto `C:\Dev\trading-app\server` and `src` onto `C:\Dev\trading-app\src`, choosing Replace each time. There is no `npm run migrate` this time.
3. **Start the server** (`npm run dev`) and press **Ctrl+Shift+R** in the browser once.

## Try it (5 minutes)

1. **Support access:** open the site signed out, go to **Sign up**: the new line is under the form. Create a test account, then open **Settings > Support access**: it shows **ON** with a 4-character ID, and the bell has "Support access is on for your account". Press **Reset key** (it asks for the password) and then **Turn off**.
2. As admin: **Business Settings > Other setup**, turn **"New accounts start with Support access on"** off, sign up another test account: Settings shows **OFF** and the sign-up line is gone. Turn it back on.
3. **Fee balance:** as admin, add a fee for a client (Money & fees, with or without a discount). Sign in as that client, **Balance**: tap the red card. Check the total, the discount countdown and **Pay this fee**.
4. **Phone home:** open the site on your phone (or Chrome DevTools phone view, signed out). Tap the tier tabs, tap **See all 6 markets**, open a feature row.
5. **Fonts:** headings should look like the site before Stage 57 (no serif), with the thin cards and soft corners still there.

## Honest limits
- Existing accounts keep their current support setting; there is no "turn it on for everyone" button, on purpose (that would mean switching on access for people who never saw the notice).
- Demo clients made with **Generate Clients** are not given support access.
- Fee payments still go through the Deposit page; they do not yet forward to the proof-of-payment screen (I can add that).
- Not tested on a real phone, Safari, a live host or real email. All checks ran in Chrome at desktop and phone sizes (320 to 430 wide).

## Go-live reminder
This stage touches who can act inside a client's account. Before real money or real customers: keep the sign-up disclosure line, keep two or more Super Admins with 2-step verification, and watch the audit log for `assist_started`, `assist_visit_disputed` and `support_key_reset`. Also: set `SCENARIOS_SCOPE=demo` (or off), rotate the old `.env` secrets, use a stronger Postgres password, back up `KYC_ENCRYPTION_KEY`, and schedule regular `pg_dump` backups.

## Files changed
`server/src/routes/auth.js`; `server/src/routes/settings.js`; `server/src/utils/supportKey.js`; `src/components/FeeBalanceSheet.jsx` (new); `src/config/notificationTypes.js`; `src/context/SettingsContext.jsx`; `src/i18n/translations.js`; `src/pages/Balance.jsx`; `src/pages/Home.jsx`; `src/pages/Signup.jsx`; `src/pages/Transactions.jsx`; `src/pages/admin/system/businessSettings/OtherSettingsModal.jsx`; `src/styles/claude-look.css`; `src/styles/fee-sheet.css` (new); `src/styles/phone-front.css`; `src/styles/redesign.css`.

## Tested
- **New server checks (48/48):** a new client gets one live key, a 4-character ID, an audit entry labelled `default_for_new_account` and a notice; Settings shows it ON; reset needs the right password; switching off works and logging in again does not switch it back on; the admin setting accepts only true/false (text, numbers and null refused), clients and signed-out users cannot change it, the change is audited; default off gives a new client no key, notice or audit entry and does not remove keys others already have; existing clients, staff and refused sign-ups never get a key.
- **New browser checks (296/296):** fonts are Sora/Inter (no serif), cards keep hairline borders and soft corners; the Fee balance card is a real button, opens the sheet by click, Enter and `/balance?fees=1`, lists each fee with the discount countdown, Escape closes it, Pay goes to the Deposit page with the true amount and changes nothing by itself, no fee card when nothing is owed, phone sheet fits and has big buttons; the sign-up line appears and disappears with the admin switch, Settings shows ON for a new account, reset and off work; phone home at 320, 360, 390 and 430 wide: no sideways scroll, the main button is on the first screen, text 16px or more, one tier card at a time with working tabs, three markets then all (every price shows its source), features closed, at most four questions, Log in kept, the desktop page keeps everything.
- **Older checks updated** for the new layout (three stacked tier cards, floating chips, first feature open, step spacing, instrument row count, the "Get started" button style), then re-run, all green: server suites 43 (77), 49 (113), 51 (50), 52 (24), 54 (93), 56 (147), 57 (43), 58 (35), email (143); browser suites 49 (71), 50 (64), 51 (157), 52 (106), 56 (61), 57 (77), 58 (61).
