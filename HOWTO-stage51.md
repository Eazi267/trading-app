# Stage 51: Front page, Login and Sign up redesign

The public front page (`/`), **Login**, **Sign up** (and the Forgot password page) have a new look. All the words on them can now be edited by you in Business Settings, and the common-questions list your clients see (Help centre and Support page) starts with ready-made starter questions you can edit, delete or add to.

**Database change? No. Server change? Yes, three small files (restart the API once). Is anyone signed out? No.**

---

## Apply it (3 minutes)

1. Unzip `pulse-stage51.zip`.
2. Copy the `src` **and** `server` folders into `C:\Dev\trading-app` and choose **Replace all** (same as the last stages).
3. Delete the old file `src\styles\home.css` (the new design does not use it any more; leaving it does no harm).
4. **Restart the API server** (the window running the server: **Ctrl+C**, then start it the way you always do). The server now checks the new "Front page" settings, so the old running copy would refuse to save them.
5. `npm run dev` for the website reloads by itself. Press **Ctrl+Shift+R** once in the browser.

Files on the website. New: `components/AuthShell.jsx`, `components/BrandMark.jsx`, `components/front/*` (Reveal, Spark, SourceChip, Ticker), `config/frontPage.js`, `config/helpStandIn.js`, `pages/admin/system/businessSettings/FrontPageModal.jsx`, `styles/front.css`. Changed: `pages/Home.jsx`, `Login.jsx`, `Signup.jsx`, `Help.jsx`, `Support.jsx`, `AdminBusinessSettings.jsx`, `HelpPageModal.jsx`, `PublicNav.jsx`, `PublicFooter.jsx`, `SettingsContext.jsx`, `i18n/translations.js`, `index.css`, `styles/auth.css`, `dash.css`, `mobile.css`, `redesign.css`.
Server: new `server/src/utils/frontPageContent.js`; changed `utils/helpContent.js`, `routes/settings.js`.

---

## What it looks like (the "new look" I am proposing for you to react to)

You asked for two things: keep the **gold and cream** brand with a **deluxe** feel (Bybit / Bitget / Headway style), and a **bold new look** to react to. This is the combination. If any part is too much or too little, tell me which and I will change that part.

**Front page (`/`)**
- **Top bar:** frosted glass that stays at the top, with links that jump to each part of the page (Markets, Tiers, Features, How it works, About), Log in, and a gold **Get started** button.
- **Hero:** a large headline with the key words in a gold gradient, a pulsing badge, two buttons, and on the right a **real price card** (a sparkline of the recent prices from this session) with two floating facts.
- **Live ticker:** the instrument prices slide across the page. Stops when you hover over it. Every price says where it comes from (Live feed / Feed delayed / Simulated).
- **Dark numbers band:** four facts taken from the platform itself (instruments, tiers, highest payout limit, share of actions logged). No invented numbers.
- **Tiers:** three cards built from your real tiers (amount range, duration, payout limit, loss cap).
- **Instruments:** a clean table with a sparkline per row. On a phone it becomes compact rows.
- **Features:** a "bento" grid of cards with icons (the first card is bigger when it fits the grid).
- **How it works:** a timeline (vertical on phones).
- **Common questions:** accordion, taken from your Help centre list.
- **Final call to action:** a dark card with a gold glow and a button to sign up.
- Works in light and dark, and with **every colour palette** you can pick in Business Settings (it only uses the palette colours). Name and logo come from your Business Settings, as before.

**Login and Sign up**
- A dark side panel with soft gold glows, your logo and name, a headline, three points and a small **live price** card; on the right the form, with a **Back to home** link and the language menu on top.
- On a phone the side panel is replaced by a small logo above the form (as before).
- **Forgot password** and the email-verify page get the same look as a raised card.
- All the form logic is unchanged (2FA code step, referral code, country, wrong-password messages).

**Motion:** things rise in as you scroll, the ticker moves, cards lift when you hover. If a visitor has "reduce motion" switched on in their device, all of it is switched off and everything is simply visible.

---

## Editing the words: Business Settings -> Messages and content -> **Front page**

Open it and you see grouped blocks (tap a block to open it). Every block has a small tag:
- **Stand-in text**: you have not changed it. It is a sensible starting text so the page never looks empty. **Visitors see it translated** into French, Spanish, Portuguese, Arabic and Chinese.
- **Your text**: you changed it. Visitors see **exactly what you typed**, in every language (admin-written text is not translated, same as before).

What you can edit: the top badge, headline (two parts, the second one is the gold part), intro, both buttons, the short points under the buttons, "Tiers", "Instruments", "Features" (add / remove / reorder cards, pick an icon from 16), "How it works" steps, the trust strip, the "Common questions" heading, the final call to action, and the Login / Sign up side-panel text. **Section switches** let you hide a whole part (for example Tiers); its link in the top bar and the matching hero link disappear with it.

Buttons at the bottom: **Save front page**, **Put back all stand-in text** (only changes what you see; nothing is saved until you press Save), and **Open the front page** to look at the result.

## Editing the questions (Help centre and Support page)

- Until you save the Help centre editor for the first time, clients see **8 starter questions** (accounts, deposits, withdrawals, sessions, payout limit, waiting results, live prices, support). The Business Settings tile says "Starter questions showing, edit to make them yours".
- Open **Help centre (FAQ)**: the starters are already in the list. Edit, delete, hide or add questions as usual and **Save**. From then on only your list is used. If you delete everything, the list stays empty (the starters do **not** come back).
- The same list feeds: the client **Help** page, the public `/help` page, the **Support** page quick answers, and the front-page questions (first 6 visible ones).
- Starter questions are translated for clients until you edit them. Category names (Account, Deposits, ...) stay English so they can match the Support topics.

---

## How to test

- [ ] Signed out, open `/`: the new page loads; the headline says "Your portfolio, managed in the open." (stand-in text); the ticker moves; every price has a small label.
- [ ] Click **Tiers** in the top bar: the page scrolls to the tiers. Click **Open an account**: it opens Sign up.
- [ ] Change the language (top bar): the headline, buttons and questions change language.
- [ ] Sign in as admin, Business Settings, **Front page**: change the badge and the headline, **Save**. Open `/` in a private window: your words show, **exactly as written** also in French.
- [ ] In **Which parts of the page show** switch **Tiers** off, Save: the tiers section and the Tiers link are gone.
- [ ] Add a feature card (pick an icon), Save: it appears on `/`. Remove all hero points: that row disappears.
- [ ] Press **Put back all stand-in text**, Save: the original text is back.
- [ ] Open the **Login** and **Sign up** pages: new look, **Back to home** works, login works, a wrong password shows the error.
- [ ] Business Settings, **Help centre (FAQ)**: the 8 starters are listed with a note. Edit one, Save. Open `/help` (signed out) and the Support page: your wording shows.
- [ ] Phone (Chrome F12, **Ctrl+Shift+M**, "iPhone 14 Pro"): no sideways scrolling on `/`, Login and Sign up; buttons easy to tap.
- [ ] Change the **Site name** and **logo** in Business Settings: the top bar, footer and the login side panel use them.
- [ ] Switch a different colour palette in Business Settings: the front page changes colour with it.

---

## What I tested

- Server: **50 new checks** (`_t51`): limits, trimming, unknown fields dropped, icon list, section switches, `null` = back to stand-in, "reset all settings" payload accepted, permissions (support, finance, client and visitor refused), nothing else in settings touched, audit entry written.
- Browser: **157 new checks** (`ui51`): the whole list above, in English and the other 5 languages (including Arabic right-to-left), phone 390 and 360 (no sideways scroll, brand name not cut, tap sizes, 16px fields), motion on / off, uploaded logo, a different palette.
- Earlier stages again (all pass): Stage 50 browser 64/64, Stage 49 browser 71/71 and server 113/113, Stage 48 browser 74/74 and "no row numbers" 26/26, Stage 43 server 77/77, Stage 45 server 51/51. Production build OK, no unused imports.
- Phone audit of all 38 screens at 360 / 390 / 430: **no screen scrolls sideways**, **no field triggers the iPhone zoom**. It also found that the Help question rows were only 19px tall: they are 48px now.
- I updated the Stage 49 browser test so it starts from a customised (empty) list, because the editor now opens with starter questions on purpose.

## Honest limits

- **I could not test on a real phone or in real Safari**, only in a simulated phone browser. Please try it on your phone.
- The **stand-in text reads like real marketing copy**. Visitors cannot tell it is a placeholder. **Replace it with your own words before you go live** (also the 8 starter questions: check that every answer is true for how you run things, for example how withdrawals are reviewed).
- The translations of the stand-in text and starter questions are **hand-made by me**, not by a professional translator. Have a native speaker read them before launch.
- Admin-written text is shown as typed in every language (it is not translated). Admin pages stay English.
- The sparkline only shows what this visitor's browser has seen since the page opened. A fresh visit shows a dashed line and "Collecting price data..." until prices arrive. It never draws made-up history.
- Without the Google Fonts connection (offline) the page falls back to your computer's normal fonts. It still looks fine but not identical.
- The Forgot password page has no side panel (same as before), just the new card look.
- Not changed in this stage: the other public pages (About, Terms, Privacy) only get the new top bar and footer.

## Go-live reminder (words and promises on public pages)

The front page is the first thing a possible client reads. Before real money:
- Replace **all stand-in text** with your own and have it checked. Do not publish claims about returns. Keep "Capped upside, uncapped downside" visible: it is true of how the tiers work.
- Decide the payout limits **in writing** and avoid "No limit" on a tier with real money.
- The earlier go-live list still applies (rotate `.env` secrets, strong Postgres password, back up `KYC_ENCRYPTION_KEY` and `PUBLIC_ID_KEY`, regular `pg_dump`, `SCENARIOS_SCOPE=demo` or off, do not run "Update existing IDs" after launch).

## What is next

Pick one: (a) deployment guide (Railway + Postgres), (b) the security review, (c) the remaining mobile items (favourite-tab bar, skeleton loading, pull to refresh), (d) automated tests and CI (Vitest/Supertest/ESLint), or (e) another round on the new look after you have seen it.
