# Stage 20 — Disputes, copy buttons, button fixes, colour schemes

No database migration. Just copy the files over, then restart the server (`npm run dev` in `server`) and the site.

## 1. Dispute button (client)
Open any deposit/withdrawal → **Dispute this** → pick what is wrong (add a note; required for "Something else") → **Send to support**.
- Creates a support case "Dispute — <transaction ID>" with the transaction attached, so nobody asks "which one?".
- Admins get a notification and see it in Support Inbox. One open dispute per transaction (a second try links to the existing case).
- Written to the audit log as `transaction_disputed`.

## 2. Copy buttons
Deposit address box (Copy address / Copy details), transaction ID and address in the detail modal, referral code, transaction refs in Support (client and admin), withdrawal address on the admin client page.

## 3. Request button: should it float?
Not on the Deposit/Withdraw form. A floating button covers the fields and invites a submit before the form is filled in. It now sits at the end of the form. The floating style stays only on the Invest page, where it is the main action.

## 4. Balance page
Deposit / Withdraw / Invest now share one top edge and height. Huge amounts no longer overlap the next column.

## 5. Colour schemes (admin)
Admin → Business Settings → **Colour scheme**.
- 40 ready palettes, or your own: brand colour, background tint (Neutral / Warm / Cool / Match accent), strength (Soft / Balanced / Vivid). That is thousands of combinations. **Surprise me** and **From my site name** make one instantly.
- Live light and dark previews first; nothing changes until **Apply to the whole site**.
- **Use for everyone** hides personal accent / mode choices. Optionally force always light or always dark.
- Button and link text contrast is checked automatically, so any colour stays readable.
- Success (green) and danger (red) colours stay fixed on purpose.
- **Back to original gold** undoes it.
