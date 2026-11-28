# Stage 23 — phone-native client pages + country → phone code

## What changed
- **Phone tabs** (phone only; desktop unchanged) on: Settings (Profile | Security | Wallet), Referral (Referrals | Bonuses | How it works), Deposit/Withdraw (New request | Recent), Investments (Invest | Active | Past), Balance (Overview | Investments).
- **Support**: on a phone you see the case list first; tapping a case opens the conversation with an "All cases" back button.
- **History / investment rows**: one line each — icon | title + details | amount. No more "Deposi t" wrapping.
- **Markets**: market list flattened into plain rows. **Balance**: flat hero + split rows.
- **Country → phone code**: changing country in Settings swaps the leading `+code` of the phone number (e.g. +234 → +44). Empty or local-format numbers (no `+`) are left alone, so your digits are never guessed.

## Apply
1. Unzip over the project (same folder structure) in VS Code.
2. `npm run dev` and open the site at phone width (F12 → device toolbar → 360px).
3. No server changes, no migration needed.

## Files
`src/components/PhoneKit.jsx`, `src/config/currencies.js` (COUNTRY_DIAL, swapPhoneCode), `src/pages/{Settings,Referral,Support,Transactions,Sessions,Balance}.jsx`, `src/styles/phonehome.css`.
