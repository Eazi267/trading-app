# Stage 22 — Phone-native Home and Performance

No database migration. Copy the files over and restart the site. Desktop is unchanged: these layouts only show on phones (600px and under).

## The idea
Phones get their own structure instead of the desktop cards squeezed down:
- **One headline figure** at the top of each screen.
- **Swipe cards** for highlights (snap into place, dots show where you are).
- **Pill tabs** so each screen holds one thing at a time.
- **Flat list rows** with dividers instead of boxes inside boxes.
- Big money figures shrink to fit instead of wrapping or overlapping.

## Home (phone)
Balance card and quick actions as before, then:
- **Swipe cards:** next step (verify / start investing / invite), total profit and ROI, active trades, win rate. Each opens the page it is about.
- **Tabs:** Markets / Positions / Activity / Trades as list rows. Replaces the two cramped desktop cards that used to sit under the phone home.
- The eye icon hides amounts in the cards and rows too.

## Performance (phone)
Total profit as the headline, Today / This week / This month as three rows, then tabs:
- **Growth:** the account chart, full width, compact axis labels (1.2M, 80K).
- **Trades:** win-rate ring, stats as rows, open exposure as labelled bars.
- **Activity:** 7/14/30/60 day chips and the activity chart.

## New files
`src/components/PhoneKit.jsx` (tabs and swipe cards, reusable for other pages), `src/components/PhoneAnalytics.jsx`.

## Next
Same treatment for Balance + Deposit/Withdraw, Markets + Invest, then admin pages.
