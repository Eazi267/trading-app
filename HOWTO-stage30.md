# Stage 30 — HOWTO (country auto-detect on signup)
Unzip over your project and restart the server. No migration.

- New `GET /api/geo` (`server/src/routes/geo.js`) reads the visitor's country from the header your host's edge adds (`CF-IPCountry` on Cloudflare, `x-vercel-ip-country` on Vercel). No IP is stored and no third-party lookup is used.
- Signup prefills the country from it. If the header isn't there (local dev, other hosts) it falls back to the browser timezone guess as before.
- The person can always change the country; once they touch the dropdown the guess never overwrites it.
- **Cloudflare note:** the header is only sent if "IP Geolocation" is on (Cloudflare dashboard → Network → IP Geolocation; it's on by default for new zones).
- Locally you will see the timezone guess only; test the server side with `curl -H "CF-IPCountry: GH" localhost:4000/api/geo`.
