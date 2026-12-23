# Stage 62: a formal deposit / withdrawal line, admin status messages, "Pay this fee" through the deposit section, and confirmation dialogs

**Needs Stage 61 applied first.** Database change: **none** (no `npm run migrate`). Server restart: **yes**. Restarting `npm run dev` is not needed (no new build config). Anyone signed out: **no**.

## What changed, and why

**1. One short line for every deposit, withdrawal and fee payment**
`Awaiting proof  >  Processing  >  Successful` (for a withdrawal the first step reads **Awaiting payout**).
- A deposit or fee payment moves to **Processing** the moment the client submits proof. A withdrawal moves to **Processing** when an admin marks it as sent. **Successful** only when an admin confirms it.
- The stored status is still pending / approved / rejected, and a pending request still never moves a balance. The line is worked out from what already exists, so old requests show it correctly too.
- The small three-dot version is on the client's recent list, the history rows, and the admin queue cards. The full track (with times) is in the detail sheet and on the "Send your payment" screen.
- Wording is now **Processing** (was "Under review") and **Successful** (was "Completed") for these three request types.

**2. Admin: a formal status message on any waiting request**
- Open a request (the **Status message** button on a queue card, or the detail sheet) and post a line like **"Awaiting blockchain confirmation 2/16"**. Quick chips for common messages, free text for anything else (3 to 120 characters), an optional counter (**2 of 16**), and a **Next step (3/16)** button that moves the counter without typing.
- The client sees the message, the counter and a thin bar on the request, plus **Earlier updates**. It can also send the client a notification ("Update on your deposit (2/16)"). That box is ticked for the first message and unticked for later nudges.
- **Remove message** clears it. Every post and removal is in the audit log (`deposit_progress_updated`, `..._cleared`). The client never sees which admin posted it.

**3. Admin: "Mark as sent" for withdrawals**
- On a withdrawal card press **Mark as sent…**, add the payout reference (transaction hash) and a note, and confirm. The request moves to **Processing**, the client is told "Your withdrawal has been sent" and sees the reference.
- **Server rule:** a withdrawal cannot be approved until it is marked as sent, and a withdrawal that is marked sent cannot be declined until you take the mark back (with a reason). The check on the client's withdrawable balance runs before you can mark it ("Do not send it").
- **Confirm sent** is what finishes it and updates the balance. Marking as sent changes no balance.

**4. The admin "Needs you" queue follows this**
- **Needs you:** deposits and fee payments in **Processing** (button **Confirm received**), withdrawals waiting for payout (**Mark as sent…**) and withdrawals sent (**Confirm sent**), and session results.
- **Waiting on the client:** deposits and fee payments with no proof yet. You can still post a status message on them.
- Each card shows the same line the client sees, plus the current message. Keyboard: Enter on a deposit arms it ("Press Enter again to confirm received"), Enter on a withdrawal that is not sent opens the Mark as sent panel.

**5. "Pay this fee" no longer creates anything**
- The button on the fee card now opens the **deposit section in fee mode** (`/transactions?fee=1`). Nothing is created and the amount is **not** filled in. The client sees "You owe $X in fees" with a **Use the full amount** button, picks coin and network, and presses **Pay fee**.
- A **confirmation dialog** then shows the amount and coin, and only **Yes, pay this fee** creates the request (double-tap safe). It lands on the same "Send your payment" screen as a deposit.

**6. Confirmation dialogs for the sensitive actions**
Each one says, in plain words, what is about to happen to which money, and Cancel is the focused button (a stray Enter never commits):
- **Bind a withdrawal wallet:** shows coin, network and the full address, a warning that a wrong address or network cannot be recovered, and a tick box "I have checked…" that must be ticked.
- **Start a session / commit funds:** tier, amount, length, what stays available, and the honest line that a result can be a gain or a loss.
- **Cancel an awaiting session:** shows tier and amount, says the money goes back to the available balance, with **Keep it** as the safe choice.
- **Request a withdrawal / a deposit / a fee payment:** amount, coin and network (and the address a withdrawal goes to; typed addresses need the tick box).
All client text is translated (French, Spanish, Portuguese, Arabic, Chinese). Admin screens stay English, as agreed.

## Steps
1. **Stop the server** (`Ctrl+C`).
2. **Copy the files.** Unzip. Drag `server` onto `C:\Dev\trading-app\server` and `src` onto `C:\Dev\trading-app\src` (Replace each time).
3. **Start the server** again, and press **Ctrl+Shift+R** in the browser once.

## Try it (10 minutes)
1. As a client, make a deposit request. Open **Deposits & Withdrawals > Recent**: the small line shows **Awaiting proof**. Add proof: it moves to **Processing**.
2. As finance admin open **Deposits & Withdrawals**: the deposit is under **Needs you** with **Confirm received**. Press **Status message**, tap **Awaiting blockchain confirmation**, set **2 of 16**, **Post message**. Reload the client page: the message, the 2/16 and the bar are there. Press **Next step** a few times.
3. Make a withdrawal as a client (the wallet must be bound). As admin: **Mark as sent…**, type a fake reference, confirm. The card now says **Sent · processing** and offers **Confirm sent**. As the client the withdrawal reads **Processing** and shows the payout reference. Press **Confirm sent**: it becomes **Successful** and only now does the balance drop.
4. As a client with an outstanding fee: **Balance > Fee balance > Pay this fee**. You land on the deposit page with an empty amount. Try **Use the full amount**, **Pay fee**, then **Cancel** in the dialog (nothing is created), then confirm it.
5. **Settings > Bind wallet**, **Sessions > Start session**, and a withdrawal request: each opens a dialog first.

## What I tested
Server suites: 13 (all earlier stages plus 60 new checks for the stages, status messages, mark-as-sent and the gates). Browser suites: 13 (all earlier stages, updated for the new wording and dialogs, plus 97 new checks including phone widths 320, 360 and 390, French, and the double-click guard on the dialogs). Everything passed. This is Chrome only.

## Honest limits
- **The status messages are typed by an admin.** Nothing here reads the blockchain, so "2/16" only changes when you change it.
- A custom message is shown to the client exactly as typed (not translated). The quick chips are translated.
- The server does not stop an admin from confirming a deposit or fee payment that has no proof (an offsite payment, say). The line is a guide there, not a lock. Withdrawals are the ones that are locked behind "Mark as sent".
- The "Cancel an awaiting session" dialog is built the same way as the others but my browser tests do not reach it (it only appears in the managed mode). Please try it once.
- Requests that were already pending when you update are placed on the line by what they already have: a deposit with proof shows **Processing**, a withdrawal shows **Awaiting payout** and needs **Mark as sent…** before it can be confirmed.
- The old `_t55assist` test belongs to the replaced Stage 55 key and was already out of date; it was not part of the regression runs.
- Not tested on a real iPhone or Safari, a live host or real email.
- Not built (say if you want it): editing the quick message chips from Business Settings.
