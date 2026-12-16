const path = require('path'); const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')
const BASE = 'http://127.0.0.1:3100'; const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const OUT = path.join(__dirname, '..')
const AXE = 'D:/BZTEST-网站项目/site/node_modules/axe-core/axe.min.js'
;(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  const out = {}
  for (const [k, vp] of Object.entries({ desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } })) {
    const ctx = await browser.newContext({ viewport: vp, ...(k === 'mobile' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : {}) })
    const page = await ctx.newPage(); const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); page.on('pageerror', e => errs.push(String(e)))
    await page.goto(BASE + '/', { waitUntil: 'load' }); await page.evaluate(() => document.fonts && document.fonts.ready); await page.waitForTimeout(1000)
    await page.addScriptTag({ path: AXE })
    const r = await page.evaluate(async () => {
      const rr = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa', 'best-practice'] } })
      const gs = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }
      return { h1: [...document.querySelectorAll('h1')].map(e => e.innerText.trim()), over: document.documentElement.scrollWidth - innerWidth, scrollH: document.documentElement.scrollHeight, enter: gs('#enterBtn'), controls: gs('.gate-controls'), hint: gs('.gate-hint'), spinLabel: document.querySelector('#spinToggle')?.getAttribute('aria-label'), spinPressed: document.querySelector('#spinToggle')?.getAttribute('aria-pressed'), landmarks: [...document.querySelectorAll('header,main,footer,section[aria-label],aside')].map(e => e.tagName + (e.getAttribute('aria-label') ? '[' + e.getAttribute('aria-label') + ']' : '')) }
    })
    await page.screenshot({ path: path.join(OUT, `gate-final-${k}.png`) })
    const r2 = await page.evaluate(async () => { const rr = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa', 'best-practice'] } }); return rr.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })) })
    out[k] = { ...r, violations: r2, errs }
    await ctx.close()
  }
  await browser.close(); fs.writeFileSync(path.join(__dirname, 'gate-final-axe.json'), JSON.stringify(out, null, 2)); console.log(JSON.stringify(out, null, 1))
})()
