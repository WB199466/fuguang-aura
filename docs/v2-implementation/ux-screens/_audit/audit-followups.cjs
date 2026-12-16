/* UX review – follow-up probes: sticky header, anchors, hero/category/collection/ranking actions, skip link, reduced motion, mobile dialog scroll & focus return. */
const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')
const BASE = process.env.UX_BASE || 'http://127.0.0.1:3100'
const OUT = path.join(__dirname, '..')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const report = { at: new Date().toISOString(), steps: {} }
const J = (o) => JSON.stringify(o)
const shot = (page, name, opts = {}) => page.screenshot({ path: path.join(OUT, name), ...opts })
const settle = async (page, ms = 700) => { await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {}); await page.waitForTimeout(ms) }
const st = (page) => page.evaluate(() => {
  const t = document.querySelector('[data-explore-state]')?.textContent || ''
  const o = {}
  for (const p of t.split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1) }
  o.cards = document.querySelectorAll('#galleryGrid .work-card').length
  o.url = location.pathname + location.search
  return o
})
const waitState = async (page, key, val, timeout = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { const s = await st(page); if (s[key] === String(val)) return s; await page.waitForTimeout(120) } throw new Error('waitState ' + key + '=' + val + ' got ' + J(await st(page))) }
async function headerInfo(page) {
  return page.evaluate(() => { const h = document.querySelector('#siteHeader'); const b = h.getBoundingClientRect(); const g = document.getElementById('gallery'); const gb = g.getBoundingClientRect(); return { scrollY: Math.round(scrollY), headerTop: Math.round(b.top), headerBottom: Math.round(b.bottom), headerH: Math.round(b.height), pos: getComputedStyle(h).position, isScrolled: h.className, galleryTop: Math.round(gb.top), hash: location.hash, overflowX: getComputedStyle(document.querySelector('.fg-explore')).overflowX } })
}

async function desktop(browser) {
  const s = report.steps
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)) })
  const go = async (hash = '') => { await page.goto(BASE + '/explore' + hash, { waitUntil: 'load' }); await page.waitForSelector('[data-explore-state]'); await settle(page, 800) }

  // A. sticky header diagnosis
  await go()
  s.headerAtTop = await headerInfo(page)
  await page.evaluate(() => window.scrollTo(0, 800)); await page.waitForTimeout(500)
  s.headerAfterScroll800 = await headerInfo(page)
  await shot(page, 'explore-desktop-scrolled-header.png')
  await page.evaluate(() => { document.querySelector('.fg-explore').style.overflowX = 'visible'; window.scrollTo(0, 820) }); await page.waitForTimeout(500)
  s.headerAfterOverflowFixProbe = await headerInfo(page)
  // restore
  await page.evaluate(() => { document.querySelector('.fg-explore').style.overflowX = '' })

  // B. anchor from nav
  await go()
  await page.locator('.site-nav a[href="#gallery"]').click(); await page.waitForTimeout(1000)
  s.anchorFromNav = await headerInfo(page)
  await shot(page, 'explore-desktop-anchor-gallery.png')

  // C. skip link
  await go()
  await page.keyboard.press('Tab'); await page.waitForTimeout(300)
  s.firstTab = await page.evaluate(() => { const a = document.activeElement; const b = a.getBoundingClientRect(); const cs = getComputedStyle(a); return { tag: a.tagName, cls: a.className, text: a.innerText.trim(), rect: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }, visibility: cs.visibility, pos: cs.position, outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor } })
  await shot(page, 'explore-desktop-skip-link.png')
  await page.keyboard.press('Enter'); await page.waitForTimeout(900)
  s.afterSkipEnter = await page.evaluate(() => { const a = document.activeElement; const g = document.getElementById('gallery').getBoundingClientRect(); return { active: a.tagName + '#' + a.id + '.' + a.className, hash: location.hash, scrollY: Math.round(scrollY), galleryTop: Math.round(g.top), outline: getComputedStyle(a).outlineStyle } })
  await page.keyboard.press('Tab'); await page.waitForTimeout(250)
  s.afterSkipTab = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { tag: a.tagName, id: a.id, cls: String(a.className).slice(0, 40), name: (a.getAttribute('aria-label') || a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40), top: Math.round(r.top) } })

  // D. hero search
  await go()
  await page.locator('#heroSearchInput').fill('极光')
  await page.locator('.hero-search-btn').click(); await page.waitForTimeout(1000)
  s.heroSearch = { ...(await st(page)), ...(await headerInfo(page)) }
  s.heroSearchTitles = await page.evaluate(() => [...document.querySelectorAll('#galleryGrid .work-title')].map(e => e.innerText.trim()))
  await shot(page, 'explore-desktop-hero-search-result.png')

  // E. quick keyword
  await go()
  await page.locator('.hero-keywords [data-quick-query="玄猫"]').click(); await page.waitForTimeout(1000)
  s.quickKeyword = { ...(await st(page)), ...(await headerInfo(page)), titles: await page.evaluate(() => [...document.querySelectorAll('#galleryGrid .work-title')].map(e => e.innerText.trim())) }

  // F. quick device
  await go()
  await page.locator('.hero-ctas [data-quick-device="phone"]').click(); await page.waitForTimeout(1000)
  s.quickDevice = { ...(await st(page)), ...(await headerInfo(page)) }

  // G. category cards
  await go()
  s.categoryCards = await page.evaluate(() => [...document.querySelectorAll('.cat-card')].map(c => ({ id: c.getAttribute('data-category-card'), label: c.getAttribute('aria-label'), count: c.querySelector('.cat-count')?.innerText.trim(), name: c.querySelector('.cat-name')?.innerText.trim() })))
  await page.locator('.cat-card[data-category-card="guofeng"]').click(); await page.waitForTimeout(1000)
  s.categoryGuofeng = { ...(await st(page)), ...(await headerInfo(page)) }
  s.categoryTitles = await page.evaluate(() => [...document.querySelectorAll('#galleryGrid .work-title')].map(e => e.innerText.trim()))

  // H. collections
  await go()
  s.collectionCards = await page.evaluate(() => [...document.querySelectorAll('.collection-card')].map(c => ({ btn: c.querySelector('.collection-btn')?.getAttribute('aria-label'), text: c.querySelector('.collection-btn')?.innerText.replace(/\s+/g, ' ').trim(), title: c.querySelector('.collection-title')?.innerText.trim() })))
  for (const id of ['red', 'landscape', 'night']) {
    await page.locator(`.collection-btn[data-collection="${id}"]`).click(); await page.waitForTimeout(900)
    s['collection_' + id] = { ...(await st(page)), ...(await headerInfo(page)) }
    await page.locator('#clearFilters').click(); await page.waitForTimeout(350)
  }

  // I. ranking
  await go()
  s.rankInitial = await page.evaluate(() => ({
    items: [...document.querySelectorAll('#rankList .rank-item')].map(li => ({ title: li.querySelector('.rank-title')?.innerText.trim(), likes: li.querySelector('.rank-likes')?.innerText.replace(/\s+/g, ' ').trim(), sub: li.querySelector('.rank-sub')?.innerText.replace(/\s+/g, ' ').trim(), aria: li.querySelector('a')?.getAttribute('aria-label') })),
    tabs: [...document.querySelectorAll('#rankTabs button')].map(b => ({ text: b.innerText.trim(), pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label') })),
  }))
  await page.locator('#rankTabs [data-rank-device="desktop"]').click(); await page.waitForTimeout(500)
  s.rankDesktop = await page.evaluate(() => [...document.querySelectorAll('#rankList .rank-item')].map(li => ({ title: li.querySelector('.rank-title')?.innerText.trim(), likes: li.querySelector('.rank-likes')?.innerText.replace(/\s+/g, ' ').trim(), sub: li.querySelector('.rank-sub')?.innerText.replace(/\s+/g, ' ').trim() })))
  await shot(page, 'explore-desktop-ranking-desktop.png')

  // L. tab order first 10
  await go()
  const order = []
  for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { tag: a.tagName, id: a.id, cls: String(a.className).slice(0, 26), name: (a.getAttribute('aria-label') || a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 24), outline: cs.outlineStyle + ' ' + parseFloat(cs.outlineWidth) } })) }
  s.tabOrder = order

  // M. deep link
  await go('?device=phone&category=guofeng&color=red'); await page.waitForTimeout(500)
  s.deepLink = { ...(await st(page)), pressed: await page.evaluate(() => [...document.querySelectorAll('#deviceTabs button[aria-pressed="true"], #categoryChips button[aria-pressed="true"], #colorChips button[aria-pressed="true"]')].map(b => b.innerText.replace(/\s+/g, ' ').trim())) }

  // empty reset focus
  await go()
  await page.locator('#searchInput').fill('zzzzzz不存在'); await page.locator('#gallerySearch button[type="submit"]').click(); await waitState(page, 'total', 0); await page.waitForTimeout(500)
  s.beforeEmptyReset = await page.evaluate(() => ({ active: document.activeElement?.tagName + '#' + document.activeElement?.id, activeVisible: !!document.activeElement?.getClientRects().length }))
  await page.locator('#emptyReset').click(); await waitState(page, 'total', 36); await page.waitForTimeout(500)
  s.afterEmptyResetFocus = await page.evaluate(() => ({ active: document.activeElement?.tagName + '#' + document.activeElement?.id, activeVisible: !!document.activeElement?.getClientRects().length }))
  // clear button focus loss
  await page.locator('#deviceTabs [data-device="phone"]').click(); await waitState(page, 'device', 'phone'); await page.waitForTimeout(300)
  await page.locator('#clearFilters').focus()
  s.beforeClearFocus = await page.evaluate(() => document.activeElement?.id)
  await page.locator('#clearFilters').click(); await page.waitForTimeout(500)
  s.afterClearFocus = await page.evaluate(() => ({ id: document.activeElement?.id, tag: document.activeElement?.tagName, hiddenBtn: document.querySelector('#clearFilters') ? document.querySelector('#clearFilters').hidden : 'gone' }))

  s.desktopErrors = errs
  await ctx.close()

  // N. reduced motion
  const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const rp = await rctx.newPage()
  await rp.goto(BASE + '/explore', { waitUntil: 'load' }); await rp.waitForSelector('[data-explore-state]'); await settle(rp, 600)
  s.reducedMotion = await rp.evaluate(() => {
    const pick = (sel, props) => { const e = document.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e); const o = {}; for (const p of props) o[p] = cs[p]; return o }
    return {
      matches: matchMedia('(prefers-reduced-motion: reduce)').matches,
      ticker: pick('.ticker-track', ['animationName', 'animationDuration', 'animationIterationCount', 'animationPlayState']),
      orbit: pick('.hero-orbit', ['animationName', 'animationDuration']),
      chipTransition: pick('.chip', ['transitionDuration', 'transitionDelay']),
      dialogAnim: (() => { const st = document.createElement('style'); st.textContent = '.fg-explore .work-dialog[open]{animation-duration:.3s !important}'; return null })(),
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
      runningAnimations: document.getAnimations ? document.getAnimations().filter(a => a.playState === 'running').map(a => (a.animationName || a.effect?.target?.className || 'anim') + ':' + Math.round(a.effect?.getComputedTiming?.().duration || 0)).slice(0, 12) : [],
    }
  })
  await rp.evaluate(() => window.scrollTo(0, 0))
  await rp.locator('.hero-keywords [data-quick-query="玄猫"]').click(); await rp.waitForTimeout(150)
  s.reducedScrollAfterQuick = await rp.evaluate(() => ({ scrollY: Math.round(scrollY), galleryTop: Math.round(document.getElementById('gallery').getBoundingClientRect().top) }))
  await rctx.close()
}

async function mobile(browser) {
  const s = report.steps
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const go = async () => { await page.goto(BASE + '/explore', { waitUntil: 'load' }); await page.waitForSelector('[data-explore-state]'); await settle(page, 800) }
  await go()
  // sticky header on mobile
  await page.evaluate(() => window.scrollTo(0, 600)); await page.waitForTimeout(500)
  s.mobileHeaderScrolled = await page.evaluate(() => { const h = document.querySelector('#siteHeader').getBoundingClientRect(); return { scrollY: Math.round(scrollY), top: Math.round(h.top), bottom: Math.round(h.bottom), pos: getComputedStyle(document.querySelector('#siteHeader')).position } })
  // dialog scrolling (correct scroll container .wd-shell)
  await page.evaluate(() => { const e = document.getElementById('gallery'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 62) }); await page.waitForTimeout(300)
  await page.locator('#galleryGrid .work-open').first().click(); await page.waitForSelector('#workDialog[open]'); await page.waitForTimeout(700)
  s.mobileDlgScrollInfo = await page.evaluate(() => { const sh = document.querySelector('#wdShell'); const c = document.querySelector('#wdClose'); const cb = c.getBoundingClientRect(); return { scrollH: sh.scrollHeight, clientH: sh.clientHeight, overflowY: getComputedStyle(sh).overflowY, closeTopBefore: Math.round(cb.top), closeVisibleBefore: cb.top >= 0 && cb.bottom <= innerHeight } })
  await page.evaluate(() => { const sh = document.querySelector('#wdShell'); sh.scrollTop = sh.scrollHeight }); await page.waitForTimeout(500)
  s.mobileDlgAfterScroll = await page.evaluate(() => {
    const sh = document.querySelector('#wdShell'); const out = {}
    for (const sel of ['#wdDownload', '#wdLike', '.wd-permalink', '#wdClose', '.wd-license', '.wd-specs']) { const e = document.querySelector(sel); if (!e) { out[sel] = null; continue } const b = e.getBoundingClientRect(); out[sel] = { top: Math.round(b.top), bottom: Math.round(b.bottom), visible: b.bottom > 0 && b.top < innerHeight && b.bottom <= innerHeight, h: Math.round(b.height), w: Math.round(b.width) } }
    return { scrollTop: Math.round(sh.scrollTop), scrollH: sh.scrollHeight, clientH: sh.clientHeight, ...out }
  })
  await shot(page, 'explore-mobile-dialog-bottom.png')
  // tap download? check href only; press close via scroll back then click - test close works
  await page.evaluate(() => { const sh = document.querySelector('#wdShell'); sh.scrollTop = 0 }); await page.waitForTimeout(300)
  await page.locator('#wdClose').click(); await page.waitForTimeout(400)
  s.mobileDlgClosedByButton = await page.evaluate(() => ({ open: document.querySelector('#workDialog').hasAttribute('open'), locked: document.documentElement.classList.contains('fg-scroll-locked'), active: document.activeElement?.getAttribute('data-open-work') || document.activeElement?.id }))

  // mobile submit Esc focus return
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300)
  await page.locator('#menuToggle').click(); await page.waitForTimeout(300)
  await page.locator('.mobile-submit-btn').click(); await page.waitForSelector('#submitDialog[open]'); await page.waitForTimeout(500)
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  s.mobileSubmitEscFocus = await page.evaluate(() => { const a = document.activeElement; return { tag: a.tagName, id: a.id, cls: String(a.className).slice(0, 50), menuHidden: document.querySelector('#mobileNav').hidden, menuToggleDisplay: getComputedStyle(document.querySelector('#menuToggle')).display } })
  // reopen via menu -> after submit success close via #submitDone? Not filling form. Close via close button and check focus:
  await page.locator('#menuToggle').click(); await page.waitForTimeout(300)
  await page.locator('.mobile-submit-btn').click(); await page.waitForSelector('#submitDialog[open]'); await page.waitForTimeout(400)
  await page.locator('#submitDialog .wd-close').click().catch(() => {}); await page.waitForTimeout(500)
  s.mobileSubmitClosedByBtn = await page.evaluate(() => { const a = document.activeElement; return { open: document.querySelector('#submitDialog').hasAttribute('open'), activeTag: a.tagName, activeId: a.id, activeCls: String(a.className).slice(0, 40) } })

  // mobile menu open and scroll: is menu sticky/visible after scrolling? menu covers 485px of 844
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200)
  await page.locator('#menuToggle').click(); await page.waitForTimeout(300)
  await page.mouse.wheel(0, 500).catch(() => {}); await page.waitForTimeout(400)
  s.mobileMenuScroll = await page.evaluate(() => { const n = document.querySelector('#mobileNav').getBoundingClientRect(); return { scrollY: Math.round(scrollY), menuTop: Math.round(n.top), menuBottom: Math.round(n.bottom), hidden: document.querySelector('#mobileNav').hidden } })
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)

  // mobile hero quick keyword
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200)
  await page.locator('.hero-keywords [data-quick-query="玄猫"]').click(); await page.waitForTimeout(1000)
  s.mobileQuickKeyword = { ...(await st(page)), scrollY: await page.evaluate(() => Math.round(scrollY)) }
  await page.screenshot({ path: path.join(OUT, 'explore-mobile-quick-keyword.png') })
  await ctx.close()
}

;(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  try { await desktop(browser) } catch (e) { report.desktopError = String(e.stack || e); console.error('DESKTOP FAILED', e) }
  try { await mobile(browser) } catch (e) { report.mobileError = String(e.stack || e); console.error('MOBILE FAILED', e) }
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'audit-followups.json'), JSON.stringify(report, null, 2))
  console.log('DONE')
})().catch(e => { console.error(e); process.exit(1) })
