# Stress test report (Stage 19)

Data used (test database only): deposits up to $123,456,789,012.34, balances above $132 billion, a 500,000,000 session
with 250,000,000 positions at 1000x, pending withdrawals/deposits in the hundreds of millions, a client with a 100-character
name and a 140-character email, unbreakable 100-character references and notes, and a support case with 300+ characters
of unbroken text.

Crawled: 15 client pages + 21 admin pages (incl. client detail with every tab) at 360 / 390 / 768 / 1280 px,
plus the drawer, quick actions, bell and avatar menus on phones.

Found and fixed
1. Big balances widened the whole page on small phones (dashboard, balance, deposit/withdraw, statement, admin dashboard, clients, funds, balance).
   Numbers now shrink only when they do not fit (src/utils/fitNumbers.js); normal amounts are untouched.
2. Long unbroken text blew the Support list/thread out to ~2,900px (client + admin). Text now wraps inside its box.
3. Client rows: long name + big balance pushed the balance off-screen. Name is cut with "..." and the balance shrinks.
4. History totals broke mid-digit. Now one line, shrunk to fit.
5. Sessions: amount chips (25% / 50% / Max) could sit under the floating Start button. Room added under the form.
6. Referral Network: duplicate React keys for graph lines (ids 1+23 vs 12+3). Fixed.

Result after fixes: 0 findings on client pages; admin: 0 (one admin support desktop issue fixed after the last full crawl and re-checked).
Not covered: dark theme and real-device Safari (no iOS in the sandbox).
