/* UX review – gate page (/）audit. Read-only against running server. */
const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')

const BASE = process.env.UX_BASE || 'http://127.0.0.1:3100'
const OUT = path.join(__dirname, '..')
const AXE = fs.readFileSync('D:/BZTEST-网站项目/site/node_modules/axe-core/axe.min.js', 'utf8')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'

const report = { base: BASE, at: new Date().toISOString(), viewports: {}, reducedMotion: {}, interaction: {}, axe: {} }

async function snap(page, name) {
  await page.screenshot({ path: path.join(OUT, name), fullPage: false })
}

async function gateInfo(page) {
  return page.evaluate(() => {
    const g = window.__fuguangGate
    const b = (sel) => {
      const el = document.querySelector(sel)
      if (!el) return null
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), font: cs.fontFamily.split(',')[0], fontSize: cs.fontSize, color: cs.color, display: cs.display, opacity: cs.opacity, vis: cs.visibility }
    }
    const texts = [...document.querySelectorAll('h1, .gate-eyebrow, .gate-sub, .gate-meta, .gate-id, .gate-hud, .gate-hint, .gate-controls, .enter-btn, .zoom-readout')].map((el) => {
      const r = el.getBoundingClientRect()
      return { sel: el.className || el.tagName, tag: el.tagName, text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), ariaHidden: el.getAttribute('aria-hidden') }
    })
    return {
      title: document.title,
      lang: document.documentElement.lang,
      h1: document.querySelector('h1')?.innerText.replace(/\s+/g, ' ').trim(),
      h1Count: document.querySelectorAll('h1').length,
      diag: g ? {
        count: g.count, itemCount: g.itemCount, distinctItems: g.distinctItems, arms: g.arms, lanes: g.lanes,
        structure: g.structure, ready: g.ready, zoom: g.zoom, zoomTarget: g.zoomTarget, mode: g.mode,
        yaw: g.yaw, pitch: g.pitch, spinning: g.spinning, paused: g.paused, reducedMotion: g.reducedMotion,
        loopActive: g.loopActive, viewport: g.viewport,
      } : null,
      fonts: {
        ready: document.fonts.status,
        ancient: document.fonts.check('40px "Fuguang Ancient"'),
        serif: document.fonts.check('16px "Fuguang Serif"'),
        sans: document.fonts.check('16px "Fuguang Sans"'),
        faces: [...document.fonts].map(f => ({ family: f.family, weight: f.weight, status: f.status })).slice(0, 20),
      },
      boxes: { h1: b('.gate-title'), eyebrow: b('.gate-eyebrow'), sub: b('.gate-sub'), enter: b('.enter-btn'), hint: b('.gate-hint'), hud: b('.gate-hud'), controls: b('.gate-controls'), header: b('.gate-header'), meta: b('.gate-meta') },
      texts,
      overflow: { innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth, innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight },
      cta: { text: document.querySelector('#enterBtn')?.innerText.replace(/\s+/g, ' ').trim(), href: document.querySelector('#enterBtn')?.getAttribute('href'), brandHref: document.querySelector('#brandLink')?.getAttribute('href') },
      canvas: { role: document.querySelector('#space')?.getAttribute('role'), label: document.querySelector('#space')?.getAttribute('aria-label')?.slice(0, 60), tabindex: document.querySelector('#space')?.getAttribute('tabindex') },
    }
  })
}

async function runViewport(browser, name, vp, extra = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, ...extra })
  const page = await ctx.newPage()
  const logs = { console: [], pageerror: [], failed: [] }
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.console.push(m.type() + ': ' + m.text()) })
  page.on('pageerror', e => logs.pageerror.push(String(e)))
  page.on('requestfailed', r => logs.failed.push(r.url() + ' :: ' + (r.failure()?.errorText || '')))
  await page.goto(BASE + '/', { waitUntil: 'load', timeout: 45000 })
  await page.waitForFunction(() => document.querySelector('[data-gate-page]')?.getAttribute('data-ready') === 'true', null, { timeout: 12000 }).catch(() => {})
  await page.waitForTimeout(1200)
  const info = await gateInfo(page)
  await snap(page, `gate-${name}.png`)

  // axe scan
  await page.addScriptTag({ content: AXE })
  const axeRes = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })
    return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 6).map(n => ({ target: n.target.join(' '), summary: n.failureSummary?.replace(/\n/g, ' ').slice(0, 240) })) }))
  }).catch(e => ({ error: String(e) }))

  report.viewports[name] = { ...info, logs, axe: axeRes }
  await ctx.close()
}

;(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  await runViewport(browser, 'desktop', { width: 1440, height: 900 })
  await runViewport(browser, 'tablet', { width: 768, height: 1024 })
  await runViewport(browser, 'mobile', { width: 390, height: 844 }, { isMobile: true, hasTouch: true })

  // ---- reduced motion ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 45000 })
    await page.waitForFunction(() => document.querySelector('[data-gate-page]')?.getAttribute('data-ready') === 'true', null, { timeout: 12000 }).catch(() => {})
    await page.waitForTimeout(600)
    const a = await page.evaluate(() => ({ yaw: window.__fuguangGate?.yaw, spinning: window.__fuguangGate?.spinning, reduced: window.__fuguangGate?.reducedMotion, loopActive: window.__fuguangGate?.loopActive }))
    await page.waitForTimeout(900)
    const b = await page.evaluate(() => ({ yaw: window.__fuguangGate?.yaw, spinning: window.__fuguangGate?.spinning }))
    const shot1 = await page.screenshot()
    await page.waitForTimeout(500)
    const shot2 = await page.screenshot()
    await page.screenshot({ path: path.join(OUT, 'gate-reduced-motion.png') })
    // Enter should be immediate (no warp wait)
    const t0 = Date.now()
    await page.click('#enterBtn')
    await page.waitForURL('**/explore', { timeout: 10000 }).catch(() => {})
    report.reducedMotion = { ...a, later: b, yawDelta: b.yaw - a.yaw, screenshotsIdentical: Buffer.compare(shot1, shot2) === 0, enterMs: Date.now() - t0, urlAfterEnter: page.url() }
    await ctx.close()
  }

  // ---- keyboard + click interactions (desktop) ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 45000 })
    await page.waitForFunction(() => document.querySelector('[data-gate-page]')?.getAttribute('data-ready') === 'true', null, { timeout: 12000 }).catch(() => {})
    await page.waitForTimeout(800)
    const r = {}
    r.tabOrder = []
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      r.tabOrder.push(await page.evaluate(() => {
        const e = document.activeElement
        if (!e) return 'none'
        const s = e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).split(' ')[0] : '')
        const cs = getComputedStyle(e)
        return s + ' | ' + (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').slice(0, 30) + ' | outline=' + cs.outlineStyle + ' ' + cs.outlineWidth
      }))
    }
    await page.screenshot({ path: path.join(OUT, 'gate-keyboard-focus.png') })
    // Focus canvas and keyboard controls
    await page.focus('#space')
    r.afterFocus = await page.evaluate(() => ({ yaw: window.__fuguangGate.yaw, pitch: window.__fuguangGate.pitch, zoom: window.__fuguangGate.zoom, zoomTarget: window.__fuguangGate.zoomTarget, hovered: window.__fuguangGate.hoveredSlug, tooltipVisible: document.querySelector('#particleTip')?.classList.contains('is-visible'), tooltipText: document.querySelector('#particleTip')?.innerText.replace(/\s+/g, ' ') }))
    await page.screenshot({ path: path.join(OUT, 'gate-canvas-focus.png') })
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(250)
    r.afterArrowRight = await page.evaluate(() => ({ yaw: window.__fuguangGate.yaw, status: document.querySelector('#gateStatus')?.textContent, focused: window.__fuguangGate.focusedSlug }))
    await page.keyboard.press('+')
    await page.keyboard.press('+')
    await page.waitForTimeout(500)
    r.afterPlus = await page.evaluate(() => ({ zoomTarget: window.__fuguangGate.zoomTarget, mode: window.__fuguangGate.mode, zoomStatus: document.querySelector('#zoomStatus')?.textContent }))
    await page.screenshot({ path: path.join(OUT, 'gate-keyboard-zoom.png') })
    await page.keyboard.press('0')
    await page.waitForTimeout(400)
    r.afterZero = await page.evaluate(() => ({ zoomTarget: window.__fuguangGate.zoomTarget, mode: window.__fuguangGate.mode }))
    await page.keyboard.press('Space')
    await page.waitForTimeout(200)
    r.afterSpace = await page.evaluate(() => ({ spinning: window.__fuguangGate.spinning, pressed: document.querySelector('#spinToggle')?.getAttribute('aria-pressed'), label: document.querySelector('#spinToggle')?.getAttribute('aria-label'), text: document.querySelector('#spinToggle')?.innerText.trim() }))
    await page.click('#spinToggle')
    await page.waitForTimeout(200)
    r.afterSpinClick = await page.evaluate(() => ({ spinning: window.__fuguangGate.spinning, pressed: document.querySelector('#spinToggle')?.getAttribute('aria-pressed'), label: document.querySelector('#spinToggle')?.getAttribute('aria-label') }))
    // hover a star -> tooltip
    const hp = await page.evaluate(() => window.__fuguangGate.hitPoints.filter(p => p.y > 0.35 * innerHeight && p.y < 0.82 * innerHeight))
    if (hp.length) {
      const p = hp[Math.floor(hp.length / 2)]
      await page.mouse.move(p.x, p.y)
      await page.waitForTimeout(400)
      r.hover = await page.evaluate(() => ({ hovered: window.__fuguangGate.hoveredSlug, tipVisible: document.querySelector('#particleTip')?.classList.contains('is-visible'), tip: document.querySelector('#particleTip')?.innerText.replace(/\s+/g, ' ').trim(), tipAria: document.querySelector('#particleTip')?.getAttribute('aria-hidden') }))
      await page.screenshot({ path: path.join(OUT, 'gate-hover-tooltip.png') })
    }
    // click a star -> zoom in
    const hp2 = await page.evaluate(() => window.__fuguangGate.hitPoints.filter(p => p.y > 0.3 * innerHeight && p.y < 0.8 * innerHeight && p.x > 0.15 * innerWidth && p.x < 0.85 * innerWidth))
    if (hp2.length) {
      const p = hp2[0]
      await page.mouse.click(p.x, p.y)
      await page.waitForTimeout(1100)
      r.afterStarClick = await page.evaluate(() => ({ zoomTarget: window.__fuguangGate.zoomTarget, mode: window.__fuguangGate.mode, picked: window.__fuguangGate.pickedSlug, focused: document.querySelector('#space') === document.activeElement }))
      await page.screenshot({ path: path.join(OUT, 'gate-star-clicked.png') })
    }
    // reset via button
    await page.click('#resetView')
    await page.waitForTimeout(500)
    r.afterResetBtn = await page.evaluate(() => ({ zoomTarget: window.__fuguangGate.zoomTarget, mode: window.__fuguangGate.mode }))
    report.interaction = r
    await ctx.close()
  }

  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'audit-gate.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
})().catch(e => { console.error('AUDIT FAILED', e); process.exit(1) })
