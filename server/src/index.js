import 'dotenv/config'
import path from 'path'
import { fileURLToPath } from 'url'
import 'express-async-errors'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import rateLimit from 'express-rate-limit'
import authRouter from './routes/auth.js'
import twoFactorRouter from './routes/twoFactor.js'
import otpRouter from './routes/otp.js'
import accountEmailRouter from './routes/accountEmail.js'
import { emailDeliveryConfigured } from './utils/mailer.js'
import transactionsRouter from './routes/transactions.js'
import usersRouter from './routes/users.js'
import settingsRouter from './routes/settings.js'
import adminRouter from './routes/admin.js'
import supportRouter from './routes/support.js'
import feesRouter from './routes/fees.js'
import sessionsRouter from './routes/sessions.js'
import pricesRouter from './routes/prices.js'
import geoRouter from './routes/geo.js'
import notificationsRouter from './routes/notifications.js'
import referralsRouter from './routes/referrals.js'
import bonusesRouter from './routes/bonuses.js'
import supportActionsRouter from './routes/supportActions.js'
import idsRouter from './routes/ids.js'
import kycRouter from './routes/kyc.js'
import auditRouter from './routes/audit.js'
import tradesRouter from './routes/trades.js'
import statementsRouter from './routes/statements.js'
import { startPriceEngine } from './services/priceEngine.js'
import { loadScenarios, startScenarioEngine } from './services/scenarioEngine.js'
import scenariosRouter from './routes/scenarios.js'
import { startAutoExpirySweep } from './jobs/autoExpiry.js'
import { refreshTierConfig, startTierSync } from './services/tierSync.js'
import { refreshControls, startControlsSync } from './utils/appControls.js'
import { backfillIds } from './utils/uid.js'
import { backfillNotifications } from './utils/backfillNotifications.js'
import adminControlsRouter from './routes/adminControls.js'
import clientEmailRouter from './routes/clientEmail.js'

if (!process.env.JWT_SECRET) {
  // Fail loudly at boot, not silently at the first login — a missing
  // secret here would otherwise mean either a crash deep inside jwt
  // .sign() on the first request, or worse, running with a `undefined`
  // secret that's the same "undefined" on every deploy.
  console.error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.')
  process.exit(1)
}
const isProduction = process.env.NODE_ENV === 'production'
if (isProduction && process.env.JWT_SECRET.length < 32) {
  // A short secret can be guessed offline from any one token. Refuse to run live with one.
  console.error('JWT_SECRET is too short for production. Use at least 32 random characters (see README).')
  process.exit(1)
}
if (isProduction && !process.env.CORS_ORIGIN) {
  console.error('CORS_ORIGIN is not set. In production set it to your website address, e.g. https://yourdomain.com')
  process.exit(1)
}

if (isProduction && !emailDeliveryConfigured()) {
  if (process.env.REQUIRE_VERIFIED_EMAIL === '1') {
    console.error('REQUIRE_VERIFIED_EMAIL=1 but no email provider is set up, so nobody could verify. Set EMAIL_PROVIDER, RESEND_API_KEY and EMAIL_FROM (see README).')
    process.exit(1)
  }
  console.warn('WARNING: no email provider configured. Verification and password-reset emails will NOT be sent.')
}

const app = express()

// Behind a host's proxy (Railway etc.) the real visitor address arrives in a
// header; without this every visitor would look like the proxy and share ONE
// rate-limit bucket. Number of proxies in front of us: TRUST_PROXY, or 1 in
// production and 0 on your own computer.
app.set('trust proxy', process.env.TRUST_PROXY !== undefined ? Number(process.env.TRUST_PROXY) : (isProduction ? 1 : 0))
app.disable('x-powered-by')
// Standard security headers (no sniffing, no framing, HSTS, ...).
app.use(helmet())
// gzip JSON responses — typically 70–90% smaller on the wire.
app.use(compression())

// credentials: true lets the browser send the session cookie to the API.
app.use(cors({ origin: (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean), credentials: true }))
// 5mb (not the 100kb default): settings carry the logo/favicon as data URLs and user profiles carry avatars/KYC images.
app.use(express.json({ limit: '5mb' }))

app.get('/health', (req, res) => res.json({ ok: true }))

// Overall ceiling per visitor address — slows scraping and brute-force of any
// endpoint. Generous for a real person; /health and prices are exempt.
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.API_RATE_LIMIT) || 3000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/prices',
  message: { error: 'Too many requests. Please slow down and try again shortly.' }
}))

app.use('/api/otp', otpRouter)
app.use('/api/auth/2fa', twoFactorRouter)
app.use('/api/auth', accountEmailRouter)
app.use('/api/auth', authRouter)
app.use('/api/transactions', transactionsRouter)
app.use('/api/users', usersRouter)
app.use('/api/settings', settingsRouter)
app.use('/api/admin/controls', adminControlsRouter)
app.use('/api/admin/ids', idsRouter)
app.use('/api/admin/email', clientEmailRouter)
app.use('/api/admin', adminRouter)
app.use('/api/support', supportRouter)
app.use('/api/fees', feesRouter)
app.use('/api/sessions', sessionsRouter)
app.use('/api/prices', pricesRouter)
app.use('/api/scenarios', scenariosRouter)
app.use('/api/geo', geoRouter)
app.use('/api/notifications', notificationsRouter)
app.use('/api/referrals', referralsRouter)
app.use('/api/bonuses', bonusesRouter)
app.use('/api/support-actions', supportActionsRouter)
app.use('/api/kyc', kycRouter)
app.use('/api/audit', auditRouter)
app.use('/api/trades', tradesRouter)
app.use('/api/statements', statementsRouter)

// Optional: let this server also serve the built website (the Vite `dist`
// folder), so the site and the API live on ONE address. No separate frontend
// host and no domain name needed, and cookies "just work" (same origin).
// Turn on with SERVE_FRONTEND=1 after running `npm run build` in the project root.
if (process.env.SERVE_FRONTEND === '1') {
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist')
  app.use(express.static(dist, {
    index: false,
    setHeaders: (res, file) => {
      // Vite names files in /assets with a content hash, so they can be cached for a year.
      res.setHeader('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache')
    }
  }))
  // Any other page URL (/dashboard, /admin/users/3, ...) is a React route: send index.html.
  app.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api')) return next()
    res.set('Cache-Control', 'no-cache')
    res.sendFile(path.join(dist, 'index.html'))
  })
}

// Kept deliberately plain and un-fancy — a real error-shape
// convention (error codes, field-level validation errors) is worth
// designing once there's more than one route file to see the
// pattern across, not invented speculatively here.
app.use((err, req, res, next) => {
  // Problems with the request itself (file too large, broken JSON) are the
  // sender's fault: tell them clearly instead of a vague 500.
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large. Use a smaller file.' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request was not valid JSON.' })
  // A malformed id in the URL (e.g. /transactions/abc) is a bad request, not a server fault.
  if (err.code === '22P02' || err.code === '22003') return res.status(404).json({ error: 'Not found.' })
  console.error(err)
  res.status(500).json({ error: 'Something went wrong.' })
})

const port = process.env.PORT || 4000
app.listen(port, async () => {
  console.log(`Pulse API listening on :${port}`)
  // Load the admin-saved tiers BEFORE the auto-expiry sweep can settle
  // anything, so settlement always uses the real payout caps.
  try { await backfillIds() } catch (err) { console.error('Could not set up IDs:', err.message) }
  try { await backfillNotifications() } catch (err) { console.error('Could not fill in notifications:', err.message) }
  await refreshTierConfig()
  startTierSync()
  await refreshControls()
  startControlsSync()
  startPriceEngine()
  try { await loadScenarios() } catch (err) { console.error('Could not load scenarios:', err.message) }
  startScenarioEngine()
  startAutoExpirySweep()
})
