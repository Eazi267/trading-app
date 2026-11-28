# UI stress test (overflow / overlay / error crawler)

Visits every client or admin page at 360, 390, 768 and 1280px wide and reports:
page errors, failed API calls, sideways page scrolling, elements outside the screen,
text cut off or squeezed into slivers, buttons covered by other elements, and
content hidden under the phone bottom bar. On phones it also opens the menu drawer,
quick actions, bell and avatar menus.

Run (needs the app, API and a database with test accounts; use a TEST database only):
    NODE_PATH=$(npm root -g) node crawl.js client            # signs in as client1@example.com
    NODE_PATH=$(npm root -g) node crawl.js admin <clientId>  # signs in as admin1@example.com
Results: /tmp/s6/stress-<role>.json and screenshots in /tmp/s6/stress/ (edit the paths at the top if needed).
Tip: run client and admin one after the other, not together (the API rate limit returns 429).
To stress it, seed the test database with huge amounts and very long names/notes first.
