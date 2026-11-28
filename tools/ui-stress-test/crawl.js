const { chromium } = require('playwright'); const fs = require('fs')
const BASE = 'http://localhost:5174'
const ROLE = process.argv[2]
const CREDS = { client: 'client1@example.com', admin: 'admin1@example.com' }
const WHALE = process.argv[3] || ''
const PAGES = {
  client: ['/dashboard','/markets','/sessions','/balance','/analytics','/transactions?tab=deposit','/transactions?tab=withdraw','/transaction-history','/referral','/notifications','/support','/kyc','/settings','/statement','/help'],
  admin: ['/dashboard','/admin/users','/admin/users/1','/admin/users/'+WHALE,'/admin/trading','/admin/support','/admin/broadcast','/admin/scenario','/admin/referral-campaigns','/admin/referral-network','/admin/business-settings','/admin/audit-log','/admin/email-outbox','/admin/accounts','/admin/generate-clients','/transactions','/markets','/analytics','/balance','/settings','/notifications']
}[ROLE]
const VIEWS = [{ n: 'p360', w: 360, h: 740 }, { n: 'p390', w: 390, h: 844 }, { n: 't768', w: 768, h: 1024 }, { n: 'd1280', w: 1280, h: 800 }]

// runs inside the page
function audit(W) {
  const out = []; const vw = W
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0' }
  const label = (e) => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40) + '"'
  const scrollAncestor = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) return p; if (s.position === 'fixed') return null } return null }
  if (document.documentElement.scrollWidth > vw + 1 || innerWidth > vw + 1) out.push({ k: 'page-h-scroll', d: `page is ${Math.max(document.documentElement.scrollWidth, innerWidth)}px wide on a ${vw}px screen` })
  const seen = new Set()
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e)) continue
    const r = e.getBoundingClientRect(); const s = getComputedStyle(e)
    if (['SCRIPT', 'STYLE', 'path', 'svg', 'circle', 'line', 'g', 'polyline', 'rect'].includes(e.tagName)) continue
    if (e.closest('svg')) continue
    // 1. pokes outside the screen (and not inside an intentionally scrolling/clipping box)
    if (r.right > 0 && r.left < vw && (r.right > vw + 1 || r.left < -1) && s.position !== 'fixed' && !scrollAncestor(e) && !e.closest('[aria-hidden=true]')) {
      const key = label(e); if (!seen.has(key) && out.filter((o) => o.k === 'outside-screen').length < 8) { seen.add(key); out.push({ k: 'outside-screen', d: `${label(e)} left=${Math.round(r.left)} right=${Math.round(r.right)} vw=${vw}` }) }
    }
    // 2. text cut off without an ellipsis
    if (e.children.length === 0 && (e.innerText || '').trim().length > 3 && /(hidden|clip)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 2 && s.textOverflow !== 'ellipsis') {
      out.push({ k: 'text-clipped', d: `${label(e)} scrollW=${e.scrollWidth} clientW=${e.clientWidth}` })
    }
    // 3. text squeezed into a sliver (wraps letter by letter)
    if (e.children.length === 0) { const t = (e.innerText || '').trim(); if (t.length > 14 && r.width > 0 && r.width < 55 && r.height > 70 && /^[^\s]+(\s|$)/.test(t)) out.push({ k: 'squeezed-text', d: `${label(e)} w=${Math.round(r.width)} h=${Math.round(r.height)}` }) }
    // 4. unbroken long text spilling out of its own box
    if (e.children.length === 0 && (e.innerText || '').trim().length > 20 && s.overflowX === 'visible' && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && s.display !== 'inline') {
      const par = e.parentElement; const pr = par.getBoundingClientRect()
      if (r.right > pr.right + 2 && !scrollAncestor(e)) out.push({ k: 'text-spills-box', d: `${label(e)} right=${Math.round(r.right)} parentRight=${Math.round(pr.right)}` })
    }
  }
  return out
}
function overlayAudit(W) {
  const out = []; const vw = W, vh = innerHeight
  const bar = document.querySelector('.m-bar'); const topbar = document.querySelector('.topbar-wrap')
  const safeTop = topbar ? topbar.getBoundingClientRect().bottom : 0
  const safeBottom = bar && getComputedStyle(bar).display !== 'none' ? bar.getBoundingClientRect().top : vh
  const label = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"'
  for (const e of document.querySelectorAll('a[href],button,input,select,textarea,[role=button]')) {
    const r = e.getBoundingClientRect(); const s = getComputedStyle(e)
    if (r.width < 4 || r.height < 4 || s.visibility === 'hidden' || s.display === 'none' || e.disabled) continue
    if (r.top < safeTop + 2 || r.bottom > safeBottom - 2 || r.left < 0 || r.right > vw) continue // only judge what the person can currently see
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (hit && hit !== e && !e.contains(hit) && !hit.contains(e)) out.push({ k: 'covered', d: `${label(e)} is covered by ${label(hit)}` })
  }
  return out.slice(0, 6)
}

;(async () => {
  const b = await chromium.launch(); const findings = []; const errsAll = []
  // sign in once, reuse the session
  const lc = await b.newContext({ viewport: { width: 1280, height: 800 } }); const lp = await lc.newPage()
  await lp.goto(BASE + '/login'); await lp.fill('input[type=email]', CREDS[ROLE]); await lp.fill('input[type=password]', 'Sandbox-Pass-2026!')
  await lp.click('button[type=submit]'); await lp.waitForTimeout(3000)
  const state = await lc.storageState(); await lc.close()
  for (const v of VIEWS) {
    const ctx = await b.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1, storageState: state, hasTouch: v.w < 700, isMobile: v.w < 700 })
    const page = await ctx.newPage(); const errs = []
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|Failed to load resource: the server responded with a status of 40[134]/.test(m.text())) errs.push('console: ' + m.text().slice(0, 160)) })
    page.on('response', (r) => { if (r.url().includes(':4010/api') && r.status() >= 400 && r.status() !== 401) errs.push(`api ${r.status()} ${r.request().method()} ${r.url().replace(/.*4010/, '')}`) })
    for (const path of PAGES) {
      if (path.endsWith('/')) continue
      errs.length = 0
      try {
        await page.goto(BASE + path, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1600)
        // dismiss cookie banner so it cannot hide real overlap problems
        const ess = page.getByRole('button', { name: /essential only/i }); if (await ess.count()) await ess.first().click().catch(() => {})
        await page.waitForTimeout(250)
        const f = [...await page.evaluate(audit, v.w), ...(v.w < 700 ? await page.evaluate(overlayAudit, v.w) : [])]
        // scroll through the page and re-check what is on screen at each step
        const H = await page.evaluate(() => document.documentElement.scrollHeight)
        if (v.w < 700) for (let y = v.h * 0.8; y < Math.min(H, v.h * 8); y += v.h * 0.8) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(120); f.push(...await page.evaluate(overlayAudit, v.w)) }
        // last thing on the page must be reachable above the bottom bar
        if (v.w < 700) { await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(150)
          const gap = await page.evaluate(() => { const bar = document.querySelector('.m-bar'); const m = document.querySelector('.page-content'); if (!bar || !m) return 99; const last = [...m.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.width > 0 }).map((e) => e.getBoundingClientRect().bottom).sort((a, c) => c - a)[0]; return Math.round(bar.getBoundingClientRect().top - last) })
          if (gap < 0) f.push({ k: 'content-under-bottom-bar', d: `last content ends ${-gap}px under the bar` }) }
        // client detail tabs
        if (path.startsWith('/admin/users/') ) {
          const tabs = await page.$$('.cd-tabs button, .cd-tabs [role=tab]'); const n = tabs.length
          for (let i = 1; i < n; i++) { await (await page.$$('.cd-tabs button, .cd-tabs [role=tab]'))[i].click().catch(() => {}); await page.waitForTimeout(500)
            const tf = [...await page.evaluate(audit, v.w), ...(v.w < 700 ? await page.evaluate(overlayAudit, v.w) : [])]
            tf.forEach((x) => findings.push({ view: v.n, page: path + ' [tab ' + i + ']', ...x })) }
        }
        const uniq = new Map(); f.forEach((x) => uniq.set(x.k + x.d, x))
        const list = [...uniq.values()]
        list.forEach((x) => findings.push({ view: v.n, page: path, ...x }))
        errs.slice(0, 6).forEach((e) => findings.push({ view: v.n, page: path, k: 'error', d: e }))
        if (list.length || errs.length) { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `/tmp/s6/stress/${ROLE}-${v.n}-${path.replace(/[^a-z0-9]+/gi, '_')}.png`, fullPage: false }).catch(() => {}) }
      } catch (e) { findings.push({ view: v.n, page: path, k: 'crawl-failed', d: e.message.slice(0, 120) }) }
    }
    // phone-only: open the menus and look for overlay problems
    if (v.w < 700) {
      await page.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500)
      const tries = [['drawer', 'button[aria-label*="menu" i], .hamburger, .topbar-menu'], ['quick-actions', '.m-bar-plus'], ['notifications', 'button:has(svg.lucide-bell)'], ['avatar', '.avatar']]
      for (const [name, sel] of tries) {
        const el = page.locator(sel).first()
        if (!(await el.count())) { findings.push({ view: v.n, page: 'menu:' + name, k: 'note', d: 'selector not found (' + sel + ')' }); continue }
        await el.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500)
        const f = [...await page.evaluate(audit, v.w)]
        f.forEach((x) => findings.push({ view: v.n, page: 'menu:' + name, ...x }))
        await page.screenshot({ path: `/tmp/s6/stress/${ROLE}-${v.n}-menu-${name}.png` }).catch(() => {})
        await page.keyboard.press('Escape').catch(() => {}); await page.mouse.click(5, 400).catch(() => {}); await page.waitForTimeout(300)
      }
    }
    await ctx.close()
  }
  fs.writeFileSync(`/tmp/s6/stress-${ROLE}.json`, JSON.stringify(findings, null, 1)); console.log(ROLE, 'done', findings.length); await b.close()
})()
