# Stage 34 — design tidy, part 1 (shared styles + client pages)

Your look is unchanged. This unifies the numbers behind it:
- Text sizes: 28 different sizes -> one scale (--fs-2xs 11, xs 12, sm 13, md 14, lg 15, xl 16, 2xl 18, 3xl 20, then the big display sizes).
- Corners: 3 to 28px mix -> --radius-sm 8, md 12, lg 16, xl 20, pill. Primary buttons now share the same corner as outline buttons.
- Panels share the card shadow; the floating customise button no longer covers the last row of a page on desktop.
All values live in src/index.css (:root). Change a token once and the whole site follows.

Checked on 14 client pages, desktop + phone, before/after screenshots: no horizontal overflow, no console errors.
Admin pages got the same token changes (the CSS is shared) but have NOT been visually checked yet: that is Stage 35.

## Steps (C:\Dev\trading-app)
1. Unzip over the project (Replace). Only src\index.css and src\styles\*.css change. No server change, no migration.
2. Restart npm run dev, hard refresh (Ctrl+Shift+R). Click through your client pages on desktop and phone.
3. Delete the three leftover backup files (not used by the site):
   git rm src/pages/AdminAccounts.jsx.bak src/pages/AdminUserDetail.jsx.bak src/pages/Login.jsx.bak
4. git add -A, git commit -m "Stage 34 design tokens", git push
