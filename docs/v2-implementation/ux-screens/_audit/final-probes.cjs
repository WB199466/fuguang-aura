const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')
const BASE = process.env.UX_BASE || 'http://127.0.0.1:3100'
const OUT = path.join(__dirname, '..')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const settle = async (page, ms = 700) => { await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {}); await page.waitForTimeout(ms) }
;(async () => {
  const out = { at: new Date().toISOString(), base: BASE }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  // 1. reduced motion gate
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); page.on('pageerror', e => errs.push(String(e)))
    await page.goto(BASE + '/', { waitUntil: 'load' }); await settle(page, 900)
    const a = await page.evaluate(() => ({ yaw: window.__fuguangGate?.yaw, spinning: window.__fuguangGate?.spinning, reduced: window.__fuguangGate?.reducedMotion, loopActive: window.__fuguangGate?.loopActive, pressed: document.querySelector('#spinToggle')?.getAttribute('aria-pressed'), label: document.querySelector('#spinToggle')?.getAttribute('aria-label'), text: document.querySelector('#spinToggle')?.innerText.trim(), ready: document.querySelector('[data-gate-page]')?.getAttribute('data-ready') }))
    const shot1 = await page.screenshot(); await page.waitForTimeout(900)
    const b = await page.evaluate(() => ({ yaw: window.__fuguangGate?.yaw, spinning: window.__fuguangGate?.spinning }))
    const shot2 = await page.screenshot()
    await page.screenshot({ path: path.join(OUT, 'gate-reduced-motion-final.png') })
    const t0 = Date.now(); await page.click('#enterBtn'); await page.waitForURL('**/explore', { timeout: 15000 }); const enterMs = Date.now() - t0
    out.reducedGate = { ...a, later: b, yawDelta: (b.yaw - a.yaw), screenshotsIdentical: Buffer.compare(shot1, shot2) === 0, enterMs, urlAfterEnter: page.url(), errs }
    await ctx.close()
  }
  // 2. normal gate toggle semantics
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await page.goto(BASE + '/', { waitUntil: 'load' }); await settle(page, 900)
    const before = await page.evaluate(() => ({ spinning: window.__fuguangGate?.spinning, pressed: document.querySelector('#spinToggle')?.getAttribute('aria-pressed'), label: document.querySelector('#spinToggle')?.getAttribute('aria-label'), text: document.querySelector('#spinToggle')?.innerText.trim() }))
    await page.click('#spinToggle'); await page.waitForTimeout(300)
    const after = await page.evaluate(() => ({ spinning: window.__fuguangGate?.spinning, pressed: document.querySelector('#spinToggle')?.getAttribute('aria-pressed'), label: document.querySelector('#spinToggle')?.getAttribute('aria-label'), text: document.querySelector('#spinToggle')?.innerText.trim() }))
    out.gateToggle = { before, after }
    await ctx.close()
  }
  // 3. wallpaper sticky checks at several scroll offsets
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' }); await settle(page, 600)
    await page.screenshot({ path: path.join(OUT, 'wallpaper-desktop-top.png') })
    const at = async (y) => { await page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), y); await page.waitForTimeout(350); return page.evaluate(() => { const g = s => { const r = document.querySelector(s).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) } }; return { scrollY: Math.round(scrollY), header: g('.wp-header'), media: g('.wp-media'), article: g('.wp-article'), mediaPos: getComputedStyle(document.querySelector('.wp-media')).position } }) }
    out.wallpaperSticky = { s0: await at(0), s150: await at(150), s300: await at(300), s450: await at(450), s700: await at(700) }
    await at(300); await page.screenshot({ path: path.join(OUT, 'wallpaper-desktop-sticky.png') })
    await ctx.close()
  }
  // 4. 404 + phone detail on final build sanity
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    const r = await page.goto(BASE + '/wallpaper/constructor', { waitUntil: 'load' }); await settle(page, 300)
    out.notFound = { status: r.status(), title: await page.title(), h1: await page.locator('h1').innerText().catch(() => '') }
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
    const p2 = await ctx2.newPage(); const r2 = await p2.goto(BASE + '/wallpaper/xuanmao-wangyue', { waitUntil: 'load' }); await settle(p2, 500)
    out.phoneDetail = await p2.evaluate(() => { const i = document.querySelector('img.wp-image'); return { status: 0, h1: document.querySelector('h1')?.innerText, natural: [i.naturalWidth, i.naturalHeight], rect: (() => { const r = i.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] })(), overflow: document.documentElement.scrollWidth - innerWidth } })
    await ctx2.close(); await ctx.close()
  }
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'final-probes.json'), JSON.stringify(out, null, 2))
  console.log(JSON.stringify(out, null, 1))
})()
