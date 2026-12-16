const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')
const BASE = process.env.UX_BASE || 'http://127.0.0.1:3100'
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const settle = async (page, ms = 600) => { await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {}); await page.waitForTimeout(ms) }
const tapProbe = () => {
  const vis = el => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
  const els = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])')].filter(e => vis(e) && !e.disabled && e.getAttribute('aria-hidden') !== 'true')
  const items = els.map(e => { const r = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase(), cls: (typeof e.className === 'string' ? e.className : '').split(/\s+/)[0] || '', id: e.id || '', text: (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 26), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 } })
  const b44 = items.filter(i => i.w < 44 || i.h < 44), b24 = items.filter(i => i.w < 24 || i.h < 24)
  const groups = {}; for (const i of b44) { const k = i.tag + '.' + i.cls; groups[k] = groups[k] || { n: 0, minW: 999, minH: 999 }; groups[k].n++; groups[k].minW = Math.min(groups[k].minW, i.w); groups[k].minH = Math.min(groups[k].minH, i.h) }
  return { total: items.length, below44: b44.length, below24: b24.length, groups, small24: b24.map(i => i.cls + '|' + i.id + '|' + i.w + 'x' + i.h + '|' + i.text) }
}
;(async () => {
  const out = { at: new Date().toISOString(), base: BASE }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  // A. mobile explore taps (after load more so all cards counted?)
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
    const page = await ctx.newPage(); await page.goto(BASE + '/explore', { waitUntil: 'load' }); await settle(page)
    out.mobileExploreTapsInitial = await page.evaluate(tapProbe)
    await page.addScriptTag({ path: 'D:/BZTEST-网站项目/site/node_modules/axe-core/axe.min.js' })
    out.mobileExploreAxe = await page.evaluate(async () => {
      const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa', 'best-practice'] } })
      return r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map(n => n.target.join(' ')) }))
    })
    await ctx.close()
  }
  // B. gate mobile taps
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
    const page = await ctx.newPage(); await page.goto(BASE + '/', { waitUntil: 'load' }); await settle(page, 900)
    out.mobileGateTaps = await page.evaluate(tapProbe)
    await ctx.close()
  }
  // C. explore reduced-motion final build
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage(); await page.goto(BASE + '/explore', { waitUntil: 'load' }); await settle(page)
    out.exploreReduced = await page.evaluate(() => { const pick = s => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return { animationName: c.animationName, animationDuration: c.animationDuration, transitionDuration: c.transitionDuration } }; return { matches: matchMedia('(prefers-reduced-motion: reduce)').matches, ticker: pick('.ticker-track'), orbit: pick('.hero-orbit, .hero-stage::before'), chip: pick('.chip'), running: document.getAnimations ? document.getAnimations().filter(a => a.playState === 'running').length : null, scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior } })
    await ctx.close()
  }
  // D. load more focus behavior + heading outline on final
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage(); await page.goto(BASE + '/explore', { waitUntil: 'load' }); await settle(page)
    out.headings = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3')].map(h => h.tagName + ' ' + (h.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)))
    await page.locator('#loadMore').scrollIntoViewIfNeeded(); await page.waitForTimeout(200)
    await page.locator('#loadMore').click(); await page.waitForTimeout(500)
    const a1 = await page.evaluate(() => ({ shown: document.querySelectorAll('#galleryGrid .work-card, #galleryGrid article').length, active: document.activeElement?.id || document.activeElement?.tagName, loadMoreHidden: document.querySelector('#loadMore')?.hidden, status: document.querySelector('#galleryStatus')?.innerText }))
    await page.locator('#loadMore').click(); await page.waitForTimeout(500)
    const a2 = await page.evaluate(() => ({ shown: document.querySelectorAll('#galleryGrid .work-card, #galleryGrid article').length, active: document.activeElement?.id || document.activeElement?.tagName, loadMoreHidden: document.querySelector('#loadMore')?.hidden, endHidden: document.querySelector('#galleryEnd')?.hidden, status: document.querySelector('#galleryStatus')?.innerText }))
    out.loadMoreFocus = { afterFirst: a1, afterSecond: a2 }
    await ctx.close()
  }
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'final-audit.json'), JSON.stringify(out, null, 2))
  console.log(JSON.stringify(out, null, 1))
})()
