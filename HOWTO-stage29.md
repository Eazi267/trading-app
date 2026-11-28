# Stage 29 — HOWTO
Unzip over your project (same paths). Restart the server (`npm run dev` in `server`) because two routes got validation. No migration.

- **Awaiting action (admin)**: each row now shows a coloured type tag — green DEPOSIT, red WITHDRAWAL, amber FEE, blue SETTLEMENT, purple PROFIT RELEASE — under the client's name.
- **Phone + country (Settings)**: phone is now a dial-code box + number. Changing the country fills the dial code automatically (even if the number was empty or had no "+"). It is saved as "+code number".
- **"Other" country** (Settings and Signup): pick Other, then type your country name; in Settings also type your own dial code. The typed name is what gets saved.
- **Verification documents per country** (`src/config/kycDocs.js`): everyone gets National ID + Passport; extras are added by country, e.g. United States → Tax ID + Driver's licence, Nigeria → NIN slip / Voter's card / Driver's licence, Ghana → Ghana Card, India → Aadhaar / PAN. Countries not listed (and "Other") get just the two standard ones. To add a country, add a line to `COUNTRY_DOCS`; to add a document type, add it to `DOC_TYPES`.
- Server: country (≤60 chars) and phone (≤40) validated; document type must look like a known code.
