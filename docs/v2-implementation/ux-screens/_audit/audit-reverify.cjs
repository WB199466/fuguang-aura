/* Re-verify reported UX/accessibility findings on a stable server (post-fix build). */
const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')
const BASE = process.env.UX_BASE || 'http://127.0.0.1:3198'
const OUT = path.join(__dirname, '..')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const AXE = fs.readFileSync('D:/BZTEST-网站项目/site/node_modules/axe-core/axe.min.js', 'utf8')
const report = { at: new Date().toISOString(), base: BASE }
const J = (o) => JSON.stringify(o)
const shot = (page, name, opts = {}) => page.screenshot({ path: path.join(OUT, name), ...opts })
const settle = async (page, ms = 600) => { await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {}); await page.waitForTimeout(ms) }
async function axeRun(page, ctxSel) {
  await page.evaluate(AXE)
  return page.evaluate(async (sel) => {
    const ctx = sel ? document.querySelector(sel) : document
    const r = await window.axe.run(ctx, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })
    return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, nodes: v.nodes.slice(0, 6).map(n => ({ target: n.target.join(' '), html: (n.html || '').slice(0, 160), summary: (n.failureSummary || '').replace(/\n/g, ' ').slice(0, 220) })) }))
  }, ctxSel || null).catch(e => ({ error: String(e) }))
}
async function collectErrors(page, bucket) {
  page.on('pageerror', e => bucket.push('pageerror: ' + String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') bucket.push('console: ' + m.text().slice(0, 200)) })
  page.on('response', r => { if (r.status() >= 400) bucket.push('http ' + r.status() + ' ' + r.url().replace(BASE, '')) })
}
const HEADER = () => { const h = document.querySelector('#siteHeader'); const b = h.getBoundingClientRect(); const g = document.getElementById('gallery'); const gb = g ? g.getBoundingClientRect() : null; return { scrollY: Math.round(scrollY), headerTop: Math.round(b.top), headerBottom: Math.round(b.bottom), headerH: Math.round(b.height), className: h.className, galleryTop: gb ? Math.round(gb.top) : null, hash: location.hash } }

async function desktop(browser) {
  const s = {}; const errs = []
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage(); await collectErrors(page, errs)
  const go = async () => { await page.goto(BASE + '/explore', { waitUntil: 'load' }); await page.waitForSelector('[data-explore-state]'); await settle(page, 800) }
  await go()
  s.sticky = await page.evaluate(async (HS) => { const H = eval('(' + HS + ')'); const top = H(); window.scrollTo({ top: 800, behavior: 'instant' }); await new Promise(r => setTimeout(r, 450)); const after = H(); window.scrollTo({ top: 0, behavior: 'instant' }); await new Promise(r => setTimeout(r, 250)); return { top, after } }, HEADER.toString())
  await page.evaluate(() => window.scrollTo({ top: 800, behavior: 'instant' })); await page.waitForTimeout(400)
  await shot(page, 'reverify-explore-desktop-scrolled.png')
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(250)
  // anchor offset
  await page.locator('.site-nav a[href="#gallery"]').click(); await page.waitForTimeout(1400)
  s.anchor = await page.evaluate((HS) => { const H = eval('(' + HS + ')'); const h = document.querySelector('#gallery h2'); const hb = h ? h.getBoundingClientRect() : null; return { ...H(), galleryH2Top: hb ? Math.round(hb.top) : null, galleryH2Bottom: hb ? Math.round(hb.bottom) : null } }, HEADER.toString())
  await shot(page, 'reverify-explore-desktop-anchor.png')
  s.axeInitial = await axeRun(page)
  s.ranking = await page.evaluate(() => [...document.querySelectorAll('#rankList li')].slice(0, 3).map(li => ({ text: (li.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80), a: li.querySelector('a')?.getAttribute('aria-label') })))
  // empty reset focus
  await go()
  await page.locator('#searchInput').fill('zzzzzz不存在的壁纸'); await page.locator('#gallerySearch button[type="submit"]').click(); await page.waitForTimeout(700)
  s.emptyShown = await page.evaluate(() => ({ emptyVisible: !document.querySelector('#galleryEmpty')?.hidden, activeBefore: document.activeElement?.id || document.activeElement?.tagName, status: document.querySelector('#galleryStatus')?.innerText || '' }))
  await page.locator('#emptyReset').click(); await page.waitForTimeout(900)
  s.afterEmptyReset = await page.evaluate(() => ({ active: document.activeElement?.id || document.activeElement?.tagName, scrollY: Math.round(scrollY), galleryTop: Math.round(document.getElementById('gallery').getBoundingClientRect().top), total: document.querySelector('[data-explore-state]')?.textContent }))
  await page.locator('#deviceTabs [data-device="phone"]').click(); await page.waitForTimeout(250)
  await page.locator('#categoryChips [data-value="guofeng"]').click(); await page.waitForTimeout(250)
  await page.locator('#colorChips [data-value="red"]').click(); await page.waitForTimeout(500)
  s.beforeClear = await page.evaluate(() => ({ active: document.activeElement?.id || document.activeElement?.tagName, clearVisible: !!document.querySelector('#clearFilters') && !document.querySelector('#clearFilters').hidden }))
  await page.locator('#clearFilters').click(); await page.waitForTimeout(900)
  s.afterClear = await page.evaluate(() => ({ active: document.activeElement?.id || document.activeElement?.tagName, total: document.querySelector('[data-explore-state]')?.textContent, clearHidden: document.querySelector('#clearFilters')?.hidden }))
  // dialog desktop: close + axe + focus
  await page.locator('#galleryGrid .work-open').first().click(); await page.waitForSelector('#workDialog[open]'); await page.waitForTimeout(500)
  s.dialogDesktop = await page.evaluate(() => { const close = document.querySelector('#wdClose'); const cb = close.getBoundingClientRect(); const d = document.querySelector('#workDialog'); const db = d.getBoundingClientRect(); const shell = document.querySelector('#wdShell'); return { closeRect: { x: Math.round(cb.x), y: Math.round(cb.y), w: Math.round(cb.width), h: Math.round(cb.height) }, dialogRect: { x: Math.round(db.x), y: Math.round(db.y), w: Math.round(db.width), h: Math.round(db.height) }, shellOverflow: getComputedStyle(shell).overflowY, closeParent: close.parentElement?.id || close.parentElement?.className, closeInShell: !!close.closest('#wdShell'), active: document.activeElement?.id, axeReady: true } })
  s.dialogDesktopAxe = await axeRun(page, '#workDialog')
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  s.afterDialogEsc = await page.evaluate(() => ({ open: document.querySelector('#workDialog')?.open, active: document.activeElement?.getAttribute('data-open-work') || document.activeElement?.id || document.activeElement?.tagName }))
  s.errs = errs
  await ctx.close()
  return s
}

async function mobile(browser) {
  const s = {}; const errs = []
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
  const page = await ctx.newPage(); await collectErrors(page, errs)
  await page.goto(BASE + '/explore', { waitUntil: 'load' }); await page.waitForSelector('[data-explore-state]'); await settle(page, 800)
  // like target sizes (scroll gallery into view)
  await page.evaluate(() => document.getElementById('gallery').scrollIntoView({ block: 'start' })); await page.waitForTimeout(500)
  s.likeRects = await page.evaluate(() => [...document.querySelectorAll('#galleryGrid .like-btn')].map(b => { const r = b.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) } }).slice(0, 14))
  s.likeMin = await page.evaluate(() => { const a = [...document.querySelectorAll('#galleryGrid .like-btn')].map(b => b.getBoundingClientRect()); return { n: a.length, minW: +Math.min(...a.map(r => r.width)).toFixed(1), minH: +Math.min(...a.map(r => r.height)).toFixed(1), below44: a.filter(r => r.width < 44 || r.height < 44).length } })
  await shot(page, 'reverify-explore-mobile-library.png')
  s.axeMobile = await axeRun(page)
  s.axeMobileGallery = await axeRun(page, '#gallery')
  // mobile dialog: scroll shell, check close stays visible; close works from bottom
  await page.locator('#galleryGrid .work-open').first().click(); await page.waitForSelector('#workDialog[open]'); await page.waitForTimeout(500)
  s.dialogBefore = await page.evaluate(() => { const c = document.querySelector('#wdClose').getBoundingClientRect(); const sh = document.querySelector('#wdShell'); const d = document.querySelector('#workDialog'); const db = d.getBoundingClientRect(); return { scrollH: sh.scrollHeight, clientH: sh.clientHeight, close: { top: Math.round(c.top), bottom: Math.round(c.bottom), w: Math.round(c.width), h: Math.round(c.height), vis: c.top >= 0 && c.bottom <= innerHeight }, dialog: { x: Math.round(db.x), y: Math.round(db.y), w: Math.round(db.width), h: Math.round(db.height) }, active: document.activeElement?.id } })
  await page.evaluate(() => { const sh = document.querySelector('#wdShell'); sh.scrollTop = sh.scrollHeight }); await page.waitForTimeout(500)
  s.dialogAfterScroll = await page.evaluate(() => { const c = document.querySelector('#wdClose').getBoundingClientRect(); const sh = document.querySelector('#wdShell'); const dl = document.querySelector('#wdDownload').getBoundingClientRect(); return { scrollTop: sh.scrollTop, close: { top: Math.round(c.top), bottom: Math.round(c.bottom), w: Math.round(c.width), h: Math.round(c.height), vis: c.top >= 0 && c.bottom <= innerHeight }, downloadVis: dl.top >= 0 && dl.bottom <= innerHeight, active: document.activeElement?.id } })
  await shot(page, 'reverify-explore-mobile-dialog-bottom.png')
  s.dialogAxe = await axeRun(page, '#workDialog')
  await page.locator('#wdClose').click(); await page.waitForTimeout(500)
  s.dialogClosedFromBottom = await page.evaluate(() => ({ open: document.querySelector('#workDialog')?.open, active: document.activeElement?.getAttribute('data-open-work') || document.activeElement?.id || document.activeElement?.tagName }))
  // mobile submit via menu: Esc → focus to menuToggle
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(300)
  await page.locator('#menuToggle').click(); await page.waitForTimeout(450)
  await page.locator('.mobile-submit-btn').click(); await page.waitForSelector('#submitDialog[open]'); await page.waitForTimeout(600)
  s.submitOpen = await page.evaluate(() => ({ active: document.activeElement?.id, menuHidden: document.querySelector('#mobileNav').hidden }))
  await page.keyboard.press('Escape'); await page.waitForTimeout(700)
  s.submitAfterEsc = await page.evaluate(() => ({ open: document.querySelector('#submitDialog')?.open, active: document.activeElement?.id || document.activeElement?.tagName, menuHidden: document.querySelector('#mobileNav')?.hidden }))
  // reopen and close via button
  await page.locator('#menuToggle').click(); await page.waitForTimeout(400)
  await page.locator('.mobile-submit-btn').click(); await page.waitForSelector('#submitDialog[open]'); await page.waitForTimeout(500)
  await page.locator('#submitClose').click(); await page.waitForTimeout(700)
  s.submitAfterCloseBtn = await page.evaluate(() => ({ open: document.querySelector('#submitDialog')?.open, active: document.activeElement?.id || document.activeElement?.tagName }))
  s.errs = errs
  await ctx.close()
  return s
}

async function gateTablet(browser) {
  const out = {}
  for (const w of [768, 800, 840, 841, 1024]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 1024 } })
    const page = await ctx.newPage()
    await page.goto(BASE + '/', { waitUntil: 'load' }); await settle(page, 800)
    const r = await page.evaluate(() => { const q = s => document.querySelector(s); const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), right: Math.round(r.right) } }; const inter = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0; const hint = R(q('.gate-hint')), ctl = R(q('.gate-controls')), enter = R(q('.enter-btn')); return { hint, ctl, enter, overlapHintCtl: inter(hint, ctl), overlapEnterCtl: inter(enter, ctl), hintLines: hint ? Math.round(hint.h) : null, innerH: innerHeight, scrollW: document.documentElement.scrollWidth, innerW: innerWidth } })
    out[w] = r
    if (w === 768) await shot(page, 'reverify-gate-tablet.png')
    await ctx.close()
  }
  return out
}

async function wallpaper(browser) {
  const out = {}
  // desktop clean top + sticky probe
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage()
    await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' }); await settle(page, 800)
    await shot(page, 'wallpaper-desktop-top.png')
    out.dTop = await page.evaluate(async () => { const H = () => ({ scrollY: Math.round(scrollY), headerTop: Math.round(document.querySelector('.wp-header').getBoundingClientRect().top), headerH: Math.round(document.querySelector('.wp-header').getBoundingClientRect().height), mediaTop: Math.round(document.querySelector('.wp-media').getBoundingClientRect().top) }); const t = H(); window.scrollTo({ top: 700, behavior: 'instant' }); await new Promise(r => setTimeout(r, 450)); const a = H(); window.scrollTo({ top: 0, behavior: 'instant' }); await new Promise(r => setTimeout(r, 250)); return { top: t, after700: a } })
    await page.evaluate(() => window.scrollTo({ top: 700, behavior: 'instant' })); await page.waitForTimeout(400); await shot(page, 'wallpaper-desktop-scrolled.png')
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(200)
    out.dAxe = await axeRun(page)
    out.dErr = []
    await ctx.close()
  }
  // mobile clean top
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); const page = await ctx.newPage()
    await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' }); await settle(page, 800)
    await shot(page, 'wallpaper-mobile-top.png')
    out.mTop = await page.evaluate(() => ({ scrollY: Math.round(scrollY), scrollW: document.documentElement.scrollWidth, innerW: innerWidth, headerTop: Math.round(document.querySelector('.wp-header').getBoundingClientRect().top), headerH: Math.round(document.querySelector('.wp-header').getBoundingClientRect().height), h1: document.querySelector('h1').innerText, mainImg: [document.querySelector('.wp-image').naturalWidth, document.querySelector('.wp-image').naturalHeight] }))
    out.mAxe = await axeRun(page)
    await ctx.close()
  }
  // tablet clean top
  {
    const ctx = await browser.newContext({ viewport: { width: 768, height: 1024 } }); const page = await ctx.newPage()
    await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' }); await settle(page, 800)
    await shot(page, 'wallpaper-tablet-top.png')
    await ctx.close()
  }
  return out
}

async function reducedGate(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); const page = await ctx.newPage()
  await page.goto(BASE + '/', { waitUntil: 'load' }); await settle(page, 700)
  const r = await page.evaluate(async () => { const c = document.querySelector('#space'); const a = c.getAttribute('aria-label') || ''; const before = c.getAttribute('data-yaw') || ''; await new Promise(r => setTimeout(r, 700)); return { matches: matchMedia('(prefers-reduced-motion: reduce)').matches, yawBefore: before, yawAfter: c.getAttribute('data-yaw') || '', spinning: document.querySelector('#spinToggle')?.getAttribute('aria-pressed') } })
  await ctx.close(); return r
}

;(async () => {
  try { const r = await fetch(BASE + '/explore'); const html = await r.text(); const m = html.match(/buildId\\":\\"([^"\\]+)/); report.buildId = m ? m[1] : null } catch (e) { report.buildIdError = String(e) }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  try {
    report.desktop = await desktop(browser)
    report.mobile = await mobile(browser)
    report.gateTablet = await gateTablet(browser)
    report.wallpaper = await wallpaper(browser)
    report.reducedGate = await reducedGate(browser)
  } catch (e) { report.error = String(e && e.stack || e) }
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'audit-reverify.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 1))
})()
