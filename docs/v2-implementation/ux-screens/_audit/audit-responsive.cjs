/* UX review – responsive (390x844 mobile, 768x1024 tablet) audit for /explore. Read-only. */
const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')

const BASE = process.env.UX_BASE || 'http://127.0.0.1:3100'
const OUT = path.join(__dirname, '..')
const AXE = fs.readFileSync('D:/BZTEST-网站项目/site/node_modules/axe-core/axe.min.js', 'utf8')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const report = { base: BASE, at: new Date().toISOString(), steps: {} }
const J = (o) => JSON.stringify(o)

const st = (page) => page.evaluate(() => {
  const t = document.querySelector('[data-explore-state]')?.textContent || ''
  const o = {}
  for (const p of t.split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1) }
  o.cards = document.querySelectorAll('#galleryGrid .work-card').length
  o.status = (document.querySelector('#galleryStatus')?.textContent || '').replace(/\s+/g, ' ').trim()
  o.url = location.pathname + location.search
  return o
})
async function waitState(page, key, value, timeout = 8000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) { const s = await st(page); if (s[key] === String(value)) return s; await page.waitForTimeout(120) }
  throw new Error(`waitState timeout ${key}=${value}; got ` + J(await st(page)))
}
async function shot(page, name, opts = {}) { await page.screenshot({ path: path.join(OUT, name), ...opts }) }
async function axe(page, ctxSel) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: AXE })
  return page.evaluate(async (sel) => {
    const r = await window.axe.run(sel ? { include: [[sel]] } : document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })
    return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, nodes: v.nodes.slice(0, 6).map(n => ({ target: n.target.join(' '), html: (n.html || '').slice(0, 180), summary: (n.failureSummary || '').replace(/\n/g, ' ').slice(0, 220) })) }))
  }, ctxSel || null).catch(e => ({ error: String(e) }))
}
async function settle(page, ms = 700) { await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {}); await page.waitForTimeout(ms) }
async function scrollWhole(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < h; y += 500) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(70) }
  await page.waitForTimeout(900)
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400)
  return h
}
async function layoutInfo(page) {
  return page.evaluate(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && el.getClientRects().length > 0 }
    const r = (sel) => { const e = document.querySelector(sel); if (!e || !vis(e)) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y + scrollY), w: Math.round(b.width), h: Math.round(b.height) } }
    const cs = (sel, p) => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[p] : null }
    const header = document.querySelector('#siteHeader'); const hb = header?.getBoundingClientRect()
    const menuToggle = document.querySelector('#menuToggle')
    return {
      innerW: innerWidth, innerH: innerHeight, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
      header: hb ? { h: Math.round(hb.height), pos: getComputedStyle(header).position } : null,
      menuToggleDisplay: menuToggle ? getComputedStyle(menuToggle).display : null, menuToggleBox: (() => { if (!menuToggle || !vis(menuToggle)) return null; const b = menuToggle.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) } })(),
      siteNavDisplay: cs('.site-nav', 'display'), headerSearchDisplay: cs('#headerSearch', 'display'), gateLinkDisplay: cs('.gate-link', 'display'), submitDisplay: cs('.site-header .submit-btn', 'display'),
      heroTitle: r('#heroTitle'), heroEyebrow: r('.hero-eyebrow'), heroLead: r('.hero-lead'), heroSearch: r('#heroSearch'), heroVisual: r('.hero-visual'), heroStats: r('.hero-stats'), ticker: r('.ticker'),
      heroKeywords: r('#heroKeywords, .hero-keywords'), quickCards: r('.hero-quick'),
      galleryHead: r('#gallery h2'), filterBar: r('#gallery .library-bar, #gallery .filter-bar, #gallery .library-filters'),
      colCount: (() => { const g = document.querySelector('#galleryGrid'); return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0 })(),
      featuredCols: (() => { const g = document.querySelector('#featured .feature-grid, #featured .featured-grid'); return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0 })(),
      overflow: [...document.querySelectorAll('body *')].filter(el => { if (!vis(el)) return false; const b = el.getBoundingClientRect(); return b.right > innerWidth + 1 || b.left < -1 }).slice(0, 25).map(el => ({ tag: el.tagName, cls: String(el.className).slice(0, 50), left: Math.round(el.getBoundingClientRect().left), right: Math.round(el.getBoundingClientRect().right) })),
    }
  })
}
async function tapTargets(page) {
  return page.evaluate(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' }
    const name = (el) => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 28)
    const els = [...document.querySelectorAll('a, button, input, select, textarea, summary, [role="button"], [tabindex]:not([tabindex="-1"])')].filter(vis)
    const small = []
    for (const el of els) {
      const b = el.getBoundingClientRect()
      const w = Math.round(b.width * 10) / 10, h = Math.round(b.height * 10) / 10
      if (Math.min(w, h) < 44) small.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 36), name: name(el), w, h, y: Math.round(b.y + scrollY) })
    }
    const byClass = {}
    for (const s of small) { const k = s.tag + '.' + (s.cls.split(' ')[0] || ''); byClass[k] = byClass[k] || { count: 0, minW: 999, minH: 999, sample: s.name, sizes: new Set() }; byClass[k].count++; byClass[k].minW = Math.min(byClass[k].minW, s.w); byClass[k].minH = Math.min(byClass[k].minH, s.h); if (byClass[k].sizes.size < 5) byClass[k].sizes.add(s.w + 'x' + s.h) }
    let groups = Object.entries(byClass).map(([k, v]) => ({ k, count: v.count, minW: v.minW, minH: v.minH, sample: v.sample, sizes: [...v.sizes] }))
    groups.sort((a, b) => (a.minH > b.minH ? 1 : -1))
    return { total: els.length, below44: small.length, groups, under24: small.filter(s => s.w < 24 || s.h < 24) }
  })
}
async function imagesInfo(page) {
  return page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')]
    return {
      total: imgs.length, complete: imgs.filter(i => i.complete).length,
      zero: imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')),
      notComplete: imgs.filter(i => !i.complete).map(i => i.getAttribute('src')),
      noAlt: imgs.filter(i => !i.hasAttribute('alt')).map(i => i.getAttribute('src')),
      alts: [...new Set(imgs.map(i => i.getAttribute('alt')).filter((v, idx, arr) => arr.indexOf(v) === idx))].slice(0, 8),
    }
  })
}

async function mobileRun(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const logs = { console: [], pageerror: [], bad: [] }
  page.on('console', m => { if (m.type() === 'error') logs.console.push(m.text().slice(0, 250)) })
  page.on('pageerror', e => logs.pageerror.push(String(e).slice(0, 400)))
  page.on('response', r => { if (r.status() >= 400) logs.bad.push(r.status() + ' ' + r.url().slice(0, 180)) })
  await page.goto(BASE + '/explore', { waitUntil: 'load', timeout: 60000 })
  await page.waitForSelector('[data-explore-state]'); await settle(page, 1200)
  const s = report.steps
  s.mobileInitial = await layoutInfo(page)
  s.mobileAxe = await axe(page)
  await shot(page, 'explore-mobile-hero.png')
  await shot(page, 'explore-mobile-full.png', { fullPage: true })
  await scrollWhole(page)
  s.mobileImages = await imagesInfo(page)
  // tap targets at top + library
  s.mobileTapAll = await tapTargets(page)
  // sections
  await page.evaluate(() => { const e = document.getElementById('gallery'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 62) }); await page.waitForTimeout(500)
  await shot(page, 'explore-mobile-library.png')
  await page.locator('#deviceTabs [data-device="phone"]').click()
  await waitState(page, 'device', 'phone')
  await page.locator('#categoryChips [data-value="guofeng"]').click(); await page.waitForTimeout(250)
  await page.locator('#colorChips [data-value="red"]').click()
  await waitState(page, 'total', 6); await page.waitForTimeout(500)
  await page.evaluate(() => { const e = document.getElementById('gallery'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 62) }); await page.waitForTimeout(250)
  await shot(page, 'explore-mobile-filter-active.png')
  s.mobileFilter = { ...(await st(page)), tapLib: await tapTargets(page) }
  await page.locator('#clearFilters').click(); await waitState(page, 'total', 36); await page.waitForTimeout(250)
  await page.locator('#searchInput').fill('zzzzzz不存在的壁纸')
  await page.locator('#gallerySearch button[type="submit"]').click()
  await waitState(page, 'total', 0); await page.waitForTimeout(400)
  await page.evaluate(() => { const e = document.getElementById('gallery'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 62) }); await page.waitForTimeout(250)
  await shot(page, 'explore-mobile-empty.png')
  s.mobileEmpty = { ...(await st(page)), active: await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName) }
  await page.locator('#emptyReset').click(); await waitState(page, 'total', 36); await page.waitForTimeout(300)
  // load more
  await page.locator('#loadMore').click(); await waitState(page, 'shown', 24); await page.waitForTimeout(200)
  await page.locator('#loadMore').click(); await waitState(page, 'shown', 36); await page.waitForTimeout(300)
  s.mobileLoadMore = await st(page)
  // back to top and menu
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500)
  await page.locator('#menuToggle').click(); await page.waitForTimeout(450)
  s.mobileMenuOpen = await page.evaluate(() => {
    const n = document.querySelector('#mobileNav'); const b = n.getBoundingClientRect(); const t = document.querySelector('#menuToggle')
    const links = [...n.querySelectorAll('a,button')].map(a => { const r = a.getBoundingClientRect(); return { name: (a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 22), w: Math.round(r.width), h: Math.round(r.height) } })
    return { hidden: n.hidden, expanded: t.getAttribute('aria-expanded'), label: t.getAttribute('aria-label'), bbox: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }, scrollH: document.documentElement.scrollHeight, innerH: innerHeight, locked: document.documentElement.classList.contains('fg-scroll-locked') || getComputedStyle(document.body).overflow === 'hidden', active: document.activeElement?.id, links, navOverflow: n.scrollHeight > n.clientHeight + 2 }
  })
  await shot(page, 'explore-mobile-menu.png')
  s.mobileMenuAxe = await axe(page, '#mobileNav')
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  s.mobileMenuEsc = await page.evaluate(() => ({ hidden: document.querySelector('#mobileNav').hidden, expanded: document.querySelector('#menuToggle').getAttribute('aria-expanded'), active: document.activeElement?.id }))
  // menu link navigation + anchor offset
  await page.locator('#menuToggle').click(); await page.waitForTimeout(350)
  await page.locator('#mobileNav a[href="#gallery"]').click(); await page.waitForTimeout(900)
  s.mobileAnchor = await page.evaluate(() => { const g = document.getElementById('gallery').getBoundingClientRect(); const h = document.querySelector('#siteHeader').getBoundingClientRect(); return { galleryTop: Math.round(g.top), headerBottom: Math.round(h.bottom), headerH: Math.round(h.height), hidden: document.querySelector('#mobileNav').hidden, scrollY: Math.round(scrollY), hash: location.hash } })
  await shot(page, 'explore-mobile-anchor-gallery.png')
  // mobile dialog
  await page.locator('#galleryGrid .work-open').first().click()
  await page.waitForSelector('#workDialog[open]'); await page.waitForTimeout(900)
  s.mobileDialog = await page.evaluate(() => {
    const d = document.querySelector('#workDialog'); const b = d.getBoundingClientRect(); const sh = d.querySelector('#wdShell')?.getBoundingClientRect()
    const img = document.querySelector('#wdImage')
    const close = document.querySelector('#wdClose')?.getBoundingClientRect()
    const cta = document.querySelector('#wdDownload')?.getBoundingClientRect()
    return {
      bbox: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }, scrollH: d.scrollHeight, clientH: d.clientHeight, scrollW: d.scrollWidth, clientW: d.clientWidth,
      shell: sh ? { x: Math.round(sh.x), y: Math.round(sh.y), w: Math.round(sh.width), h: Math.round(sh.height) } : null,
      closeBox: close ? { w: Math.round(close.width), h: Math.round(close.height) } : null,
      downloadBox: cta ? { w: Math.round(cta.width), h: Math.round(cta.height) } : null,
      active: document.activeElement?.id, imgW: img?.naturalWidth, imgH: img?.naturalHeight, imgRenderedW: Math.round(img?.getBoundingClientRect().width || 0),
      title: document.querySelector('#wdTitle')?.innerText, index: document.querySelector('#wdIndex')?.innerText,
      overflowX: d.scrollWidth > d.clientWidth + 1,
    }
  })
  await shot(page, 'explore-mobile-dialog-top.png')
  const dlgScroll = await page.evaluate(() => { const d = document.querySelector('#workDialog'); d.scrollTop = d.scrollHeight; return { st: d.scrollTop, ch: d.clientHeight, sh: d.scrollHeight } })
  await page.waitForTimeout(500)
  await shot(page, 'explore-mobile-dialog-bottom.png')
  s.mobileDialogScroll = dlgScroll
  s.mobileDialogBottom = await page.evaluate(() => {
    const d = document.querySelector('#workDialog'); const els = ['#wdDownload', '#wdLike', '.wd-permalink', '.wd-index']
    const o = {}; for (const sel of els) { const e = d.querySelector(sel); if (!e) { o[sel] = null; continue } const b = e.getBoundingClientRect(); o[sel] = { top: Math.round(b.top), bottom: Math.round(b.bottom), visible: b.top >= 0 && b.bottom <= innerHeight, w: Math.round(b.width), h: Math.round(b.height), pos: getComputedStyle(e).position } }
    return { ...o, scrollTop: Math.round(d.scrollTop), footerSticky: d.querySelector('.wd-foot') ? getComputedStyle(d.querySelector('.wd-foot')).position : null }
  })
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  // mobile submit: open menu, tap submit
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300)
  await page.locator('#menuToggle').click(); await page.waitForTimeout(350)
  await page.locator('.mobile-submit-btn').click(); await page.waitForSelector('#submitDialog[open]'); await page.waitForTimeout(600)
  s.mobileSubmitOpen = await page.evaluate(() => {
    const d = document.querySelector('#submitDialog'); const b = d.getBoundingClientRect()
    return { bbox: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }, scrollH: d.scrollHeight, clientH: d.clientHeight, scrollW: d.scrollWidth, clientW: d.clientWidth, active: document.activeElement?.id, locked: document.documentElement.classList.contains('fg-scroll-locked'), menuHidden: document.querySelector('#mobileNav').hidden }
  })
  await shot(page, 'explore-mobile-submit-top.png')
  // scroll dialog to bottom and try submit empty
  await page.evaluate(() => { const d = document.querySelector('#submitDialog'); d.scrollTop = d.scrollHeight })
  await page.waitForTimeout(400)
  await shot(page, 'explore-mobile-submit-bottom.png')
  await page.locator('#submitSubmit').click(); await page.waitForTimeout(500)
  s.mobileSubmitEmpty = await page.evaluate(() => {
    const d = document.querySelector('#submitDialog'); const err = document.querySelector('#submitError'); const eb = err?.getBoundingClientRect(); const nd = document.querySelector('#submitName'); const nb = nd?.getBoundingClientRect()
    return { errorHidden: err?.hidden, errorText: err?.innerText.trim(), errorRect: eb ? { top: Math.round(eb.top), bottom: Math.round(eb.bottom), inView: eb.top >= 0 && eb.bottom <= innerHeight } : null, nameRect: nb ? { top: Math.round(nb.top), bottom: Math.round(nb.bottom), inView: nb.top >= 0 && nb.bottom <= innerHeight } : null, active: document.activeElement?.id, scrollTop: Math.round(d.scrollTop), scrollH: d.scrollHeight, clientH: d.clientHeight }
  })
  await shot(page, 'explore-mobile-submit-error.png')
  // error clears on edit?
  await page.locator('#submitName').fill('移动端审查'); await page.waitForTimeout(300)
  s.mobileSubmitAfterEdit = await page.evaluate(() => ({ errorHidden: document.querySelector('#submitError')?.hidden, text: document.querySelector('#submitError')?.innerText.trim() }))
  // close via Esc
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  s.mobileSubmitEsc = await page.evaluate(() => ({ open: document.querySelector('#submitDialog')?.hasAttribute('open'), locked: document.documentElement.classList.contains('fg-scroll-locked'), active: (document.activeElement?.className || document.activeElement?.id || '').toString().slice(0, 60) }))
  s.mobileLogs = logs
  await ctx.close()
}

async function tabletRun(browser) {
  const ctx = await browser.newContext({ viewport: { width: 768, height: 1024 }, hasTouch: true, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const logs = { console: [], pageerror: [], bad: [] }
  page.on('console', m => { if (m.type() === 'error') logs.console.push(m.text().slice(0, 250)) })
  page.on('pageerror', e => logs.pageerror.push(String(e).slice(0, 400)))
  page.on('response', r => { if (r.status() >= 400) logs.bad.push(r.status() + ' ' + r.url().slice(0, 180)) })
  await page.goto(BASE + '/explore', { waitUntil: 'load', timeout: 60000 })
  await page.waitForSelector('[data-explore-state]'); await settle(page, 1000)
  const s = report.steps
  s.tabletInitial = await layoutInfo(page)
  await shot(page, 'explore-tablet-hero.png')
  await scrollWhole(page)
  s.tabletImages = await imagesInfo(page)
  await page.evaluate(() => { const e = document.getElementById('gallery'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 62) }); await page.waitForTimeout(500)
  await shot(page, 'explore-tablet-library.png')
  s.tabletAxe = await axe(page)
  s.tabletTap = await tapTargets(page)
  // menu
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300)
  const mt = await page.evaluate(() => getComputedStyle(document.querySelector('#menuToggle')).display)
  s.tabletMenuToggle = mt
  if (mt !== 'none') {
    await page.locator('#menuToggle').click(); await page.waitForTimeout(400)
    await shot(page, 'explore-tablet-menu.png')
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  }
  // dialog
  await page.locator('#galleryGrid .work-open').first().click()
  await page.waitForSelector('#workDialog[open]'); await page.waitForTimeout(800)
  s.tabletDialog = await page.evaluate(() => { const d = document.querySelector('#workDialog'); const b = d.getBoundingClientRect(); return { bbox: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }, scrollH: d.scrollHeight, clientH: d.clientHeight, scrollW: d.scrollWidth, clientW: d.clientWidth } })
  await shot(page, 'explore-tablet-dialog.png')
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  // submit
  await page.locator('.site-header .submit-btn').click().catch(async () => { await page.locator('#menuToggle').click(); await page.waitForTimeout(300); await page.locator('.mobile-submit-btn').click() })
  await page.waitForSelector('#submitDialog[open]'); await page.waitForTimeout(500)
  s.tabletSubmit = await page.evaluate(() => { const d = document.querySelector('#submitDialog'); const b = d.getBoundingClientRect(); return { bbox: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }, scrollH: d.scrollHeight, clientH: d.clientHeight } })
  await shot(page, 'explore-tablet-submit.png')
  s.tabletLogs = logs
  await ctx.close()
}

;(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  try { await mobileRun(browser) } catch (e) { report.mobileError = String(e.stack || e); console.error('MOBILE FAILED', e) }
  try { await tabletRun(browser) } catch (e) { report.tabletError = String(e.stack || e); console.error('TABLET FAILED', e) }
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'audit-responsive.json'), JSON.stringify(report, null, 2))
  console.log('DONE', report.mobileError ? 'mobile-error ' : '', report.tabletError ? 'tablet-error ' : '')
})().catch(e => { console.error('FATAL', e); process.exit(1) })
