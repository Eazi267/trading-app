import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, Check, ShieldCheck, Mail, Phone, Sprout, TrendingUp, Gem, Crown, Layers, Sparkles, Wallet, Clock, ShieldOff, BadgeCheck, LineChart, ListOrdered, LifeBuoy
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import { TIERS, payoutHeadline, payoutRuleOf } from '../config/tiers.js'
import { BRAND as BRAND_DEFAULTS } from '../config/brand.js'
import { DEFAULT_FRONT_PAGE as D, FRONT_ICONS, getFrontPage, pick } from '../config/frontPage.js'
import { effectiveHelpQA } from '../config/helpStandIn.js'
import PublicNav from '../components/PublicNav.jsx'
import PublicFooter from '../components/PublicFooter.jsx'
import Reveal from '../components/front/Reveal.jsx'
import Spark from '../components/front/Spark.jsx'
import SourceChip from '../components/front/SourceChip.jsx'
import Ticker, { formatPrice } from '../components/front/Ticker.jsx'
import usePhone from '../components/front/usePhone.js'
import PhoneActionBar from '../components/front/PhoneActionBar.jsx'

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

// "Tier 1 — Starter" → a small label ("Tier 1") over the title ("Starter"). A name with no dash simply has no label of its own.
function splitTierName(name, index) {
  const parts = String(name || '').split(/\s+[—–-]\s+/)
  if (parts.length > 1) return [parts[0], parts.slice(1).join(' — ')]
  return [`0${index + 1}`, parts[0]]
}

// Display info per instrument. Prices themselves always come from the app.
const SYMBOL_INFO = {
  'BTC/USD': { name: 'Bitcoin', type: 'Crypto', short: 'BTC' },
  'ETH/USD': { name: 'Ethereum', type: 'Crypto', short: 'ETH' },
  'EUR/USD': { name: 'Euro / US Dollar', type: 'Forex', short: 'EU' },
  'GBP/USD': { name: 'Pound / US Dollar', type: 'Forex', short: 'GB' },
  'XAU/USD': { name: 'Gold', type: 'Metals', short: 'Au' },
  'XAG/USD': { name: 'Silver', type: 'Metals', short: 'Ag' }
}

// The public front page. Every word that is not a number from the platform comes from Business Settings → Front page
// (stand-in text until the admin edits it). Tiers, prices and counts are always real, never typed in.
export default function Home() {
  const { prices, history, priceFeedStatus, priceSources } = useApp()
  const { currentUser } = useAuth()
  const { settings, brand } = useSettings()
  const { t: tr, lang } = useLanguage()
  const fp = getFrontPage(settings)
  const show = fp.show
  const phone = usePhone()
  // Phone only: one tier is shown at a time (picked with the tabs), and only the first few markets until "See all" is tapped.
  const [tierPick, setTierPick] = useState(0)
  const [allMarkets, setAllMarkets] = useState(false)
  const [marketTab, setMarketTab] = useState('all')
  const PHONE_MARKETS = 4
  const PHONE_QUESTIONS = 4

  const symbols = Object.keys(prices)
  const feedError = priceFeedStatus?.error
  const mainSymbol = prices['BTC/USD'] != null ? 'BTC/USD' : symbols[0]
  // Highest payout limit on the public page: "No limit" if any tier has none; otherwise the biggest multiple (flat-amount tiers are in dollars, so they are not compared with percentages).
  const multiples = TIERS.map(payoutRuleOf).filter((r) => r.mode === 'multiple' || r.mode === 'lowest').map((r) => r.multiplier)
  const maxPayout = TIERS.some((t) => payoutRuleOf(t).mode === 'none') ? tr('No limit') : multiples.length ? `${Math.max(...multiples) * 100}%` : null
  const topMultiple = multiples.length ? Math.max(...multiples) : 0
  const primaryHref = currentUser ? '/dashboard' : '/signup'
  const primaryLabel = currentUser ? tr('Go to dashboard') : pick(fp.hero.primaryCta, D.hero.primaryCta, tr, true)
  const secondary = pick(fp.hero.secondaryCta, D.hero.secondaryCta, tr)
  const badge = pick(fp.hero.badge, D.hero.badge, tr)
  const tagline = brand.tagline === BRAND_DEFAULTS.tagline ? tr(brand.tagline) : brand.tagline
  const points = fp.heroPoints.map((p) => tr(p))
  const chipA = { icon: FRONT_ICONS[fp.chips.aIcon] || FRONT_ICONS[D.chips.aIcon], label: pick(fp.chips.aLabel, D.chips.aLabel, tr, true) }
  const chipB = { icon: FRONT_ICONS[fp.chips.bIcon] || FRONT_ICONS[D.chips.bIcon], label: pick(fp.chips.bLabel, D.chips.bLabel, tr, true), value: pick(fp.chips.bValue, D.chips.bValue, tr, true) }
  const allQuestions = show.faq ? effectiveHelpQA(settings, tr).filter((q) => !q.hidden) : []
  const questions = allQuestions.slice(0, phone ? PHONE_QUESTIONS : 6)
  const trust = fp.trust.map((p) => tr(p))
  const hasContact = settings.companyEmail || settings.companyPhone

  const navLinks = [
    show.markets && { href: '#markets', label: tr('Markets') },
    show.tiers && { href: '#tiers', label: tr('Tiers') },
    show.features && { href: '#features', label: tr('Features') },
    show.steps && { href: '#how-it-works', label: tr('How it works') },
    { to: '/about', label: tr('About') }
  ].filter(Boolean)

  const liveRows = symbols.filter((s) => s !== mainSymbol).slice(0, 3)

  // Phone: the markets list can be filtered by type (All / Crypto / Forex / Metals) and shows the first few rows until "See all".
  const marketTypes = [...new Set(symbols.map((sy) => (SYMBOL_INFO[sy] || {}).type).filter(Boolean))]
  const tabSymbols = phone && marketTab !== 'all' ? symbols.filter((sy) => (SYMBOL_INFO[sy] || {}).type === marketTab) : symbols
  const shownMarkets = phone && !allMarkets ? tabSymbols.slice(0, PHONE_MARKETS) : tabSymbols
  // Phone: four round shortcuts under the hero, like the quick-action row on an exchange app
  const shortcuts = [
    show.markets && symbols.length > 0 && { href: '#markets', label: tr('Markets'), Icon: LineChart },
    show.tiers && { href: '#tiers', label: tr('Tiers'), Icon: Layers },
    show.steps && fp.steps.items.length > 0 && { href: '#how-it-works', label: tr('How it works'), Icon: ListOrdered },
    { to: '/help', label: tr('Help'), Icon: LifeBuoy }
  ].filter(Boolean)

  const tiersBlock = (
    <>
{show.tiers && (
    <section className="fx-sec" id="tiers">
      <Reveal className="fx-sec-head">
        <h2>{pick(fp.tiers.title, D.tiers.title, tr, true)}</h2>
        {pick(fp.tiers.intro, D.tiers.intro, tr) && <p>{pick(fp.tiers.intro, D.tiers.intro, tr)}</p>}
      </Reveal>
      {phone && TIERS.length > 1 && (
        <div className="fx-tabs" role="tablist" aria-label={tr('Session tiers')} data-testid="tier-tabs">
          {TIERS.map((tier, i) => (
            <button key={tier.id} type="button" role="tab" id={`tier-tab-${i}`} aria-selected={tierPick === i} aria-controls="tier-panel" className={tierPick === i ? 'on' : ''} onClick={() => setTierPick(i)}>
              {splitTierName(tier.name, i)[1]}
            </button>
          ))}
        </div>
      )}
      <div className="fx-tiers">
        {TIERS.map((tier, i) => {
          if (phone && i !== Math.min(tierPick, TIERS.length - 1)) return null
          const TierIcon = [Sprout, TrendingUp, Gem][i] || Crown
          const headline = payoutHeadline(tier)
          const rule = payoutRuleOf(tier)
          const [eyebrow, title] = splitTierName(tier.name, i)
          const capped = rule.mode !== 'none'
          // How this tier's limit compares with the highest one (only when both are multiples, so it is never a made-up number).
          const share = (rule.mode === 'multiple' || rule.mode === 'lowest') && topMultiple ? Math.max(10, Math.round((rule.multiplier / topMultiple) * 100)) : null
          const tone = TIERS.length < 2 || i === 0 ? 'plain' : i === TIERS.length - 1 ? 'ink' : 'gold'
          return (
            <Reveal key={tier.id} className={`fx-card fx-tier fx-tier-${tone}`} delay={phone ? 0 : i * 70} {...(phone ? { role: 'tabpanel', id: 'tier-panel', 'aria-labelledby': `tier-tab-${i}` } : {})}>
              <div className="fx-tier-top">
                <span className="fx-tier-ic"><TierIcon size={20} /></span>
                <span className="fx-tier-lvl" aria-hidden="true">
                  {TIERS.map((t, n) => <i key={t.id} className={n <= i ? 'on' : ''} />)}
                </span>
              </div>
              <span className="fx-tier-eyebrow">{eyebrow}</span>
              <h3>{title}</h3>
              <p className="fx-tier-desc">{tier.description}</p>
              <div className="fx-tier-big">
                <small>{tr('Max payout on a gain')}</small>
                <b>{headline.value}</b>
                {share != null && <span className="fx-meter" aria-hidden="true"><i style={{ width: `${share}%` }} /></span>}
              </div>
              <figure className="fx-payoff">
                <svg viewBox="0 0 240 60" aria-hidden="true" focusable="false">
                  <line className="fx-pf-base" x1="2" y1="36" x2="238" y2="36" />
                  {capped ? (
                    <>
                      <path className="fx-pf-ghost" d="M170 14 L226 1" />
                      <path className="fx-pf-line" d="M6 54 L170 14 L234 14" />
                      <circle className="fx-pf-dot" cx="170" cy="14" r="4" />
                    </>
                  ) : (
                    <path className="fx-pf-line" d="M6 54 L226 2" />
                  )}
                </svg>
                <figcaption>{capped ? tr('Illustration only: gains stop at the limit, losses do not.') : tr('Illustration only: this tier has no gain limit.')}</figcaption>
              </figure>
              <ul className="fx-tier-facts">
                <li><Wallet size={16} aria-hidden="true" /><span>{tr('Session amount')}</span><b>{formatMoney(tier.minDeposit)} – {formatMoney(tier.maxDeposit)}</b></li>
                {tier.durationRange && (
                  <li><Clock size={16} aria-hidden="true" /><span>{tr('Duration')}</span><b>{tier.durationRange.min}–{tier.durationRange.max} {tr('days')}</b></li>
                )}
                <li><ShieldOff size={16} aria-hidden="true" /><span>{tr('Loss cap')}</span><b>{tr('None')}</b></li>
              </ul>
              <Link to={primaryHref} className="btn-primary fx-tier-btn">
                {currentUser ? tr('Open dashboard') : tr('Get started')} <ArrowRight size={15} />
              </Link>
            </Reveal>
          )
        })}
      </div>
      {pick(fp.tiers.note, D.tiers.note, tr) && <p className="fx-note">{pick(fp.tiers.note, D.tiers.note, tr)}</p>}
    </section>
  )}
    </>
  )

  const marketsBlock = (
    <>
{show.markets && symbols.length > 0 && (
    <section className="fx-sec" id="markets">
      <Reveal className="fx-sec-head">
        <h2>{pick(fp.markets.title, D.markets.title, tr, true)}</h2>
        {pick(fp.markets.intro, D.markets.intro, tr) && <p>{pick(fp.markets.intro, D.markets.intro, tr)}</p>}
      </Reveal>
      {phone && marketTypes.length > 1 && (
        <div className="fx-mtabs" role="tablist" aria-label={tr('Market type')} data-testid="market-tabs">
          {['all', ...marketTypes].map((ty) => (
            <button key={ty} type="button" role="tab" aria-selected={marketTab === ty} className={marketTab === ty ? 'on' : ''} onClick={() => { setMarketTab(ty); setAllMarkets(false) }}>
              {ty === 'all' ? tr('All') : tr(ty)}
            </button>
          ))}
        </div>
      )}
      <Reveal className="fx-card fx-mlist">
        <div className="fx-mhead"><span>{tr('Instrument')}</span><span>{tr('Type')}</span><span>{tr('Source')}</span><span className="num">{tr('Price')}</span></div>
        {shownMarkets.map((symbol) => {
          const info = SYMBOL_INFO[symbol] || { name: symbol, type: '—', short: symbol.slice(0, 2) }
          return (
            <div className="fx-mrow" key={symbol}>
              <div className="fx-sym"><i>{info.short}</i><div>{symbol}<small>{info.name}</small></div></div>
              <span className="fx-mtype">{tr(info.type)}</span>
              <span className="fx-msrc"><SourceChip source={priceSources[symbol]} feedError={feedError} /></span>
              <span className="fx-mspark"><Spark history={history} symbol={symbol} tone="direction" height={34} width={110} fill={false} /></span>
              <b className="num">{formatPrice(prices[symbol])}</b>
            </div>
          )
        })}
      </Reveal>
      {phone && tabSymbols.length > PHONE_MARKETS && (
        <button type="button" className="fx-more" aria-expanded={allMarkets} onClick={() => setAllMarkets((v) => !v)} data-testid="markets-more">
          {allMarkets ? tr('Show fewer markets') : tr('See all {n} markets').replace('{n}', String(tabSymbols.length))}
        </button>
      )}
    </section>
  )}
    </>
  )

  return (
    <div className={`home fx${phone ? ' fx-phone' : ''}`}>
      <PublicNav links={navLinks} />

      <main>
        {/* ---------- hero ---------- */}
        <header className="fx-hero">
          <div className="fx-hero-bg" aria-hidden="true" />
          <div className="fx-wrap fx-hero-grid">
            <div className="fx-hero-copy">
              {badge && <span className="fx-badge fx-rise">{badge}</span>}
              <h1 className="fx-rise" style={{ '--d': '70ms' }}>
                {pick(fp.hero.titleStart, D.hero.titleStart, tr, true)}{lang === 'zh' ? '' : ' '}
                <em>{pick(fp.hero.titleAccent, D.hero.titleAccent, tr, true)}</em>
              </h1>
              <p className="fx-lead fx-rise" style={{ '--d': '140ms' }}>
                {tagline && <strong>{tagline} </strong>}
                {pick(fp.hero.lead, D.hero.lead, tr)}
              </p>
              <div className="fx-cta fx-rise" id="fx-hero-cta" style={{ '--d': '210ms' }}>
                <Link to={primaryHref} className="btn-primary fx-btn-lg">
                  {primaryLabel} <ArrowRight size={18} />
                </Link>
                {secondary && show.tiers && <a href="#tiers" className="fx-ghost">{secondary}</a>}
              </div>
              {!phone && points.length > 0 && (
                <ul className="fx-points fx-rise" style={{ '--d': '280ms' }}>
                  {points.map((p) => <li key={p}><Check size={15} /> {p}</li>)}
                </ul>
              )}
            </div>

            <div className="fx-visual fx-rise" style={{ '--d': '200ms' }}>
              <div className="fx-glow" aria-hidden="true" />
              <div className="fx-card fx-live">
                <div className="fx-live-head">
                  <strong>{tr('Market pricing')}</strong>
                  {mainSymbol && <SourceChip source={priceSources[mainSymbol]} feedError={feedError} />}
                </div>
                {mainSymbol ? (
                  <>
                    <div className="fx-live-main">
                      <span>{mainSymbol}</span>
                      <b>{formatPrice(prices[mainSymbol])}</b>
                    </div>
                    <div className="fx-live-chart">
                      <Spark history={history} symbol={mainSymbol} height={110} width={400} className="fx-spark-lg" />
                      <span className="fx-live-empty">{tr('Collecting price data…')}</span>
                    </div>
                    <div className="fx-spark-cap">{mainSymbol} · {tr('recent price history from this session')}</div>
                    {!phone && liveRows.map((symbol) => (
                      <div key={symbol} className="fx-row">
                        <span>{symbol}</span>
                        <b>{formatPrice(prices[symbol])}</b>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="fx-spark-cap">{tr('Collecting price data…')}</p>
                )}
              </div>
              {!phone && fp.chips.aShow !== false && maxPayout && (
                <div className="fx-float fx-float-a">
                  <span className="fx-float-ic"><chipA.icon size={17} /></span>
                  <span><small>{chipA.label}</small><b>{maxPayout}</b></span>
                </div>
              )}
              {!phone && fp.chips.bShow !== false && (
                <div className="fx-float fx-float-b">
                  <span className="fx-float-ic"><chipB.icon size={17} /></span>
                  <span><small>{chipB.label}</small><b>{chipB.value}</b></span>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* phone: four round shortcuts under the hero (like the quick-action row of an exchange app) */}
        {phone && shortcuts.length > 1 && (
          <nav className="fx-wrap fx-quick" aria-label={tr('Shortcuts')} data-testid="quick-actions">
            {shortcuts.map(({ href, to, label, Icon }) => {
              const inner = <><span className="fx-q-ic"><Icon size={21} /></span><span className="fx-q-lb">{label}</span></>
              return to
                ? <Link key={label} to={to} className="fx-q">{inner}</Link>
                : <a key={label} href={href} className="fx-q">{inner}</a>
            })}
          </nav>
        )}

        {/* phone: the hero's checklist sits on the page itself, one short line per point */}
        {phone && points.length > 0 && (
          <div className="fx-wrap">
            <ul className="fx-why" data-testid="fx-why">
              {points.map((p) => <li key={p}><span className="fx-why-ic"><Check size={16} /></span>{p}</li>)}
            </ul>
          </div>
        )}

        {/* the moving price strip and the four number tiles are desktop extras: the phone shows prices in the Markets section instead */}
        {!phone && show.ticker && <Ticker prices={prices} priceSources={priceSources} feedError={feedError} />}

        {/* ---------- numbers from the platform ---------- */}
        {!phone && show.stats && (
          <div className="fx-wrap">
            <Reveal className="fx-stats">
              <div><b>{symbols.length}</b><span>{tr('Instruments')}</span></div>
              <div><b>{TIERS.length}</b><span>{tr('Session tiers')}</span></div>
              <div><b>{maxPayout || '—'}</b><span>{tr('Highest payout limit')}</span></div>
              <div><b>100%</b><span>{tr('Of actions logged')}</span></div>
            </Reveal>
          </div>
        )}

        <div className="fx-wrap">
          {/* phone: Bybit-style order (markets first, then the products); desktop keeps tiers first */}
          {phone ? <>{marketsBlock}{tiersBlock}</> : <>{tiersBlock}{marketsBlock}</>}

          {/* ---------- features ---------- */}
          {show.features && fp.features.items.length > 0 && (
            <section className="fx-sec" id="features">
              <Reveal className="fx-sec-head">
                <h2>{pick(fp.features.title, D.features.title, tr, true)}</h2>
                {pick(fp.features.intro, D.features.intro, tr) && <p>{pick(fp.features.intro, D.features.intro, tr)}</p>}
              </Reveal>
              {phone ? (
                <div className="fx-flist">
                  {fp.features.items.map((f, i) => {
                    const Icon = FRONT_ICONS[f.icon] || Sparkles
                    return (
                      <details key={`${f.title}-${i}`}>
                        <summary><span className="fx-feat-ic"><Icon size={19} /></span><span className="fx-flist-t">{tr(f.title)}</span></summary>
                        {f.body && <p>{tr(f.body)}</p>}
                      </details>
                    )
                  })}
                </div>
              ) : (
              <div className="fx-bento">
                {fp.features.items.map((f, i, all) => {
                  const Icon = FRONT_ICONS[f.icon] || Sparkles
                  const rest = all.length % 3
                  const cls = (rest === 2 && i === 0 ? ' lg' : '') + (rest === 1 && i === all.length - 1 ? ' wide' : '')
                  return (
                    <Reveal className={`fx-card fx-feat${cls}`} key={`${f.title}-${i}`} delay={(i % 3) * 70}>
                      <span className="fx-feat-ic"><Icon size={21} /></span>
                      <h3>{tr(f.title)}</h3>
                      {f.body && <p>{tr(f.body)}</p>}
                    </Reveal>
                  )
                })}
              </div>
              )}
            </section>
          )}

          {/* ---------- how it works ---------- */}
          {show.steps && fp.steps.items.length > 0 && (
            <section className="fx-sec" id="how-it-works">
              <Reveal className="fx-sec-head">
                <h2>{pick(fp.steps.title, D.steps.title, tr, true)}</h2>
                {pick(fp.steps.intro, D.steps.intro, tr) && <p>{pick(fp.steps.intro, D.steps.intro, tr)}</p>}
              </Reveal>
              <ol className="fx-steps">
                {fp.steps.items.map((s, i) => (
                  <Reveal as="li" className="fx-step" key={`${s.title}-${i}`} delay={i * 70}>
                    <span className="fx-step-n">{i + 1}</span>
                    <h3>{tr(s.title)}</h3>
                    {s.body && <p>{tr(s.body)}</p>}
                  </Reveal>
                ))}
              </ol>
            </section>
          )}

          {/* ---------- common questions ---------- */}
          {questions.length > 0 && (
            <section className="fx-sec" id="faq">
              <Reveal className="fx-sec-head">
                <h2>{pick(fp.faq.title, D.faq.title, tr, true)}</h2>
                {pick(fp.faq.intro, D.faq.intro, tr) && <p>{pick(fp.faq.intro, D.faq.intro, tr)}</p>}
              </Reveal>
              <Reveal className="fx-faq">
                {questions.map((qa) => (
                  <details key={qa.id}>
                    <summary>{qa.question}</summary>
                    <p style={{ whiteSpace: 'pre-line' }}>{qa.answer}</p>
                  </details>
                ))}
              </Reveal>
              <p className="fx-faq-more">
                <Link to="/help">{tr('Open the Help centre →')}</Link>
              </p>
            </section>
          )}
        </div>

        {/* ---------- trust strip ---------- */}
        {show.trust && (trust.length > 0 || hasContact) && (
          <Reveal className="fx-trust">
            {trust.map((text, i) => <span key={text}>{[ShieldCheck, BadgeCheck, Layers][i % 3] && (() => { const I = [ShieldCheck, BadgeCheck, Layers][i % 3]; return <I size={15} /> })()} {text}</span>)}
            {settings.companyEmail && <span><Mail size={15} /> {settings.companyEmail}</span>}
            {settings.companyPhone && <span><Phone size={15} /> {settings.companyPhone}</span>}
          </Reveal>
        )}
      </main>

      <PublicFooter />
      {phone && <PhoneActionBar loggedIn={Boolean(currentUser)} href={primaryHref} label={primaryLabel} />}
    </div>
  )
}
