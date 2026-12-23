# Stage 52: Phone look, login fix, tier cards, price badge, editable floating facts

**Database change? No. Server change? Yes, one small file (restart the API once). Is anyone signed out? No.**

What is in this stage:
1. **Login / Sign up on your Android**: the content touching the card edge is fixed, and the phone now gets its own screen design.
2. **A phone-only look for the public pages** (not the laptop page made smaller).
3. **Top-bar price badge** follows **BTC/USD** by default (with a small picker).
4. **Tier cards redesigned**.
5. **The two floating facts on the front page are now editable** in Business Settings.

---

## Apply it (3 minutes)

1. Unzip `pulse-stage52.zip`.
2. Copy the `src` **and** `server` folders into `C:\Dev\trading-app` and choose **Replace all**.
3. **Restart the API server** (Ctrl+C in the server window, then start it as you always do). It must know about the new "floating facts" settings.
4. `npm run dev` for the website reloads by itself. Press **Ctrl+Shift+R** once. On your phone, pull the page down to refresh (or close and reopen the tab).

New files: `components/front/usePhone.js`, `PhoneRail.jsx`, `PhoneActionBar.jsx`, `SnapDots.jsx`, `styles/phone-front.css`.
Changed: `pages/Home.jsx`, `components/AuthShell.jsx`, `Topbar.jsx`, `PublicNav.jsx`, `config/frontPage.js`, `FrontPageModal.jsx`, `i18n/translations.js`, `index.css`, `styles/front.css`, `nav.css`, `mobile.css`, `redesign.css`. Server: `server/src/utils/frontPageContent.js`.

---

## 1. The Android login problem (your screenshot)

**Cause:** on phones an older rule drew a card (border and background) around the login form, and a newer rule removed that card's side padding. So the logo, "Welcome back", the fields and "Forgot password?" sat directly on the border.

**Fix:** the old card rule is gone. The phone login is now the new phone design (section 2), with proper side margins, 54px fields, a 56px button and bigger tap areas for "Forgot password?" and "Create an account".

## 2. The phone look (public pages)

You said the phone still looked like a shrunk laptop page. These parts are now built differently on a phone (screens up to 720px wide; the laptop page is unchanged):

- **Top bar:** slim app bar with your logo, language and **Log in**. The big **Open an account** button lives in the hero.
- **Hero:** a dark "app home" panel. Headline, one full-width gold button, the short points as swipeable chips, then the live price card with your two facts underneath as two small tiles.
- **Section tabs:** a row of tabs (Markets, Tiers, Features, How it works, FAQ) that sticks under the top bar, highlights where you are and jumps to a section when tapped. Only parts that are switched on appear.
- **Bottom action bar:** once the hero button scrolls away, **Open an account** and **Log in** float at the bottom, under the thumb. It hides while the hero button or the final call to action is on screen. Signed-in visitors see **Go to dashboard**.
- **Tiers:** swipe sideways; the next card peeks in; dots show which one you are on.
- **Features:** one grouped list. Tap a row to open it (the first starts open).
- **How it works:** a vertical timeline.
- **Headings** are left-aligned like a native screen.
- **Login / Sign up:** a dark header (Back to home, language, logo, headline) with the form rising from below as a rounded sheet. All the form logic is unchanged.

Not touched in this stage: the screens **after signing in** (client app and admin). They already have their own phone layout from earlier stages. Tell me if you want them to get the same new look.

## 3. Top-bar price badge

- It used to say "Some prices simulated" because it only turned "Live" when **every** instrument (including forex and gold, which are always simulated) was live.
- Now it follows one price, **BTC/USD** by default, and tells the truth about that price: `BTC/USD · Live feed · Updated 12s`, `… · Feed delayed · …` or `… · Simulated · …`. On a phone it reads **BTC Live**.
- **Tap it** to open a small list of all instruments, each with its own source label. Pick another and the badge follows it. The choice is remembered **on this device** only. Esc or tapping elsewhere closes the list.

## 4. Tier cards

Same real data (amounts, durations, payout limits come from your tiers), new design: icon and level bars that rise with the tier, a small "Tier 1" label over the title ("Starter"), a big gradient payout number with a bar that compares it with your highest limit, a small sketch of how a payout limit works (marked **"Illustration only"**, not a forecast), icon rows for amount / duration / loss cap, and the button. Card 1 is light, card 2 has a gold edge, the last one is dark. Nothing says "most popular" (that would be an invented claim).
The "Tier 1 — Starter" name is split at the dash; a tier name without a dash simply shows a number label.

## 5. Editing the floating facts

Business Settings -> Messages and content -> **Front page** -> block **Floating facts next to the price card**:
- Switch each fact on or off.
- Change the icon (17 to choose from) and the words.
- **The payout number itself (for example 1000%) cannot be typed.** It is worked out from your tiers, so it can never be wrong or out of date. Change the tiers and it follows.
- Untouched = stand-in text (translated for visitors). Edited = shows exactly what you typed.

---

## How to test

- [ ] On your phone, open the site signed out: dark hero, full-width **Open an account** button, section tabs under the top bar.
- [ ] Scroll down: the bottom bar slides up. Scroll to the final call to action: it steps aside.
- [ ] Swipe the tier cards; the dots change. Tap a feature row; it opens.
- [ ] Tap **Log in**: dark header, form sheet, nothing touches the edges. Log in with a real account.
- [ ] Open Sign up on the phone: same sheet; the form scrolls.
- [ ] Signed in on the laptop: the top badge reads `BTC/USD · …`. Click it, pick `ETH/USD`, reload: it remembers.
- [ ] Laptop front page: the three new tier cards (light / gold edge / dark). Switch dark mode and try a different colour palette.
- [ ] Business Settings -> Front page -> Floating facts: change the first label, switch the second off, **Save front page**, open `/`: the hero shows your change, and the number is still automatic.
- [ ] Switch the language to French on your phone: tabs, caption under the tier sketch and the badge are translated.

## What was tested here

Server checks 24/24 (floating-facts validation, saving, audit log, permissions). Browser checks 106/106 (tier cards, editing, badge and picker, phone layout, bottom bar, tabs, swipe dots, login on the phone layout, translations, no sideways scrolling at 360 / 390 / 430px). All earlier stage tests still pass (the older ones that described the old phone login were updated). Light and dark checked by screenshot.

## Honest limits

- Tested in a desktop browser pretending to be a phone, **not on a real phone or in Safari**. Please look on your Android and tell me anything that feels off (spacing, sticky bars, swipe).
- The stand-in texts (headline, features, steps, questions) read like real claims. Replace them with your own wording before launch. Translations are hand-made, not professional.
- Admin-typed text is not translated (same rule as before).
- The tier sketch is an illustration of the rule "gains stop at the limit, losses do not". It is not computed from any client's results.
- Your own text on the front page: "Results certified by a adminstrator" has two typos, it should be "Results certified by an administrator".

## Before you go live

- **"XM Markets" is the name of a real, regulated broker.** Pick a site name you own before launch; a look-alike name can confuse visitors and cause legal trouble.
- Reminder from the go-live checklist: choose payout limits deliberately and in writing. Avoid "No limit" once real money is involved.
