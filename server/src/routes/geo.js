import { Router } from 'express'

// Best-guess country for the signup form. No third-party lookup and no
// IP is stored: when the site sits behind Cloudflare (or a similar CDN) the
// edge already tells us the visitor's country in a header, so we just read it.
// With no such header (local dev, other hosts) we answer null and the
// browser falls back to its timezone guess. It is only ever a prefill —
// the person can change the country before submitting.
const ISO_TO_NAME = {
  NG: 'Nigeria', US: 'United States', GB: 'United Kingdom', CA: 'Canada', ZA: 'South Africa', GH: 'Ghana',
  KE: 'Kenya', UG: 'Uganda', TZ: 'Tanzania', RW: 'Rwanda', ET: 'Ethiopia', SN: 'Senegal', CI: "Côte d'Ivoire",
  DE: 'Germany', FR: 'France', ES: 'Spain', IT: 'Italy', NL: 'Netherlands', IE: 'Ireland', PT: 'Portugal',
  BE: 'Belgium', AT: 'Austria', PL: 'Poland', CH: 'Switzerland', SE: 'Sweden', NO: 'Norway', DK: 'Denmark',
  TR: 'Turkey', AU: 'Australia', NZ: 'New Zealand', JP: 'Japan', CN: 'China', HK: 'Hong Kong', IN: 'India',
  PK: 'Pakistan', BD: 'Bangladesh', PH: 'Philippines', ID: 'Indonesia', VN: 'Vietnam', TH: 'Thailand',
  MY: 'Malaysia', SG: 'Singapore', AE: 'United Arab Emirates', SA: 'Saudi Arabia', IL: 'Israel', EG: 'Egypt',
  MA: 'Morocco', BR: 'Brazil', MX: 'Mexico', CO: 'Colombia', AR: 'Argentina'
}

const router = Router()

router.get('/', (req, res) => {
  const iso = String(req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || '').toUpperCase()
  res.set('Cache-Control', 'no-store')
  res.json({ country: ISO_TO_NAME[iso] || null })
})

export default router
