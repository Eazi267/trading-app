# Stage 27 — fixes from your phone screenshots

1. **Tabs not switching (admin Dashboard, and Transactions/Accounts/Scenario side cards)**: a side-card rule was overriding the "hide inactive section" rule. Fixed in `phonehome.css`; confirmed by tapping every tab in a test browser.
2. **Start session button**: now sits at the end of the form (like the withdrawal button), no more floating over the fields.
3. **Admin Clients**: slim rows — avatar, name, email, one-line "Tier · Demo · n pending", balance. Chips removed on phone, hairline dividers, flagged clients get a red ring.
4. **Trading console**: Positions | History | Session are now three equal pills (short labels on phone, full names on desktop).
5. **Support (new case)**: pick a service (Deposits, Withdrawals, Investments, Balance & statements, Account & security, Referrals & bonuses, Something else), then the specific problem (e.g. "My deposit has not been credited"). The subject is filled for you and the message box tells you what detail helps. Menu lives in `src/config/supportTopics.js` — edit it to add or rename options. No server change.

Growth/Trades/Activity on Home analytics already switched correctly in testing; if they still look empty on your phone, hard-refresh (the old CSS may be cached) and tell me which one.

Apply: unzip over the project, `npm run dev`. Files: phonehome.css, dash.css, AdminUsers, AdminTrading, Support, config/supportTopics.js.
