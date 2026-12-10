# Stage 33 — language pop-up + built-in translations (free, no paid API)

Apply AFTER Stage 32 (this zip also contains src/pages/Settings.jsx, App.jsx, MobileDock.jsx — they include Stage 32's label change).

## What it does
- When a visitor's country (server header, else timezone, else browser language) points to French, Spanish, Portuguese,
  Arabic or Chinese, a pop-up offers the site in that language. It is shown ONCE, after the cookie banner is answered,
  and written in the offered language. "Keep English" dismisses it for good.
- A language menu is always available: top of the Log in / Sign up forms, public pages' nav, and Settings > Profile.
- Arabic switches the whole page to right-to-left automatically.
- Choice is remembered in the browser. Any text without a translation simply stays English (nothing breaks).

## Translated so far
Public nav, Log in, Sign up, the client menu (sidebar + phone tab bar). Admin pages stay English on purpose.

## Steps (C:\Dev\trading-app)
1. Unzip over the project (Replace). No new packages, no migration, no server change.
2. Restart npm run dev, hard refresh (Ctrl+Shift+R).
3. Test: open the site in a private window; set Windows/Chrome language or use the menu. To see the pop-up again,
   clear site data (or run in the console: localStorage.clear()).
4. Commit and push.

## Translating more screens later
In any page: import { useLanguage } from '../context/LanguageContext.jsx', then  const { t } = useLanguage()  and write
{t('Some English text')}. Add that exact sentence to each language block in src/i18n/translations.js.
Tell me which pages next and I will do them.

Note: the translations are mine, not from a professional translator — fine for UI words, but have a native speaker
review them before launch.
