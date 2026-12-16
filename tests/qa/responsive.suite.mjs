// Responsive / horizontal-overflow suite: 1440×900, 768×1024, 390×844 for /, /explore, /wallpaper/[id].
import { Suite, assert, attachDiagnostics, launchBrowser, shot, settle, sleep } from './lib/harness.mjs'

const VIEWPORTS = [
  { id: '1440', name: 'desktop', width: 1440, height: 900 },
  { id: '768', name: 'tablet', width: 768, height: 1024 },
  { id: '390', name: 'mobile', width: 390, height: 844 },
]
const ROUTES = [
  { id: 'home', path: '/', label: '星门 /' },
  { id: 'explore', path: '/explore', label: '首页 /explore' },
  { id: 'wallpaper', path: '/wallpaper/tianque-xuanyu', label: '详情页 /wallpaper/tianque-xuanyu' },
]

async function measureOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement
    const body = document.body
    const vw = window.innerWidth
    const offenders = []
    for (const el of Array.from(body.querySelectorAll('*'))) {
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      const r = el.getBoundingClientRect()
      if (r.width < 1 || r.height < 1) continue
      // fixed/absolute decorations clipped by an overflow-hidden ancestor do not create page scroll.
      if (r.right > vw + 1.5) {
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls: typeof el.className === 'string' ? el.className.slice(0, 80) : '',
          id: el.id || '',
          right: Math.round(r.right),
          width: Math.round(r.width),
          position: cs.position,
        })
      }
      if (offenders.length >= 12) break
    }
    return {
      innerWidth: vw,
      docScrollWidth: doc.scrollWidth,
      docClientWidth: doc.clientWidth,
      bodyScrollWidth: body.scrollWidth,
      overflow: Math.max(doc.scrollWidth, body.scrollWidth) - vw,
      offenders,
    }
  })
}

export async function runResponsiveSuite({ base, browser }) {
  const s = new Suite('responsive', '三视口无横向溢出（1440×900 / 768×1024 / 390×844 × 星门/首页/详情页）')

  for (const vp of VIEWPORTS) {
    for (const route of ROUTES) {
      const id = `RWD-${vp.id}-${route.id}`
      await s.check(id, `${vp.name} ${vp.width}×${vp.height} ${route.label}：scrollWidth ≤ innerWidth，无横向滚动`, async () => {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
        const page = await ctx.newPage()
        const diag = attachDiagnostics(page)
        try {
          const resp = await page.goto(base + route.path, { waitUntil: 'domcontentloaded', timeout: 30000 })
          assert(resp && resp.status() === 200, `HTTP status ${resp ? resp.status() : 'null'}`)
          await settle(page, 5000)
          await sleep(600)
          const m = await measureOverflow(page)
          const file = await shot(page, `${id}-${vp.width}x${vp.height}`, { fullPage: false })
          if (m.overflow > 1) {
            throw new Error(
              `horizontal overflow ${m.overflow}px (scrollWidth=${m.docScrollWidth}, body=${m.bodyScrollWidth}, innerWidth=${m.innerWidth}); offenders=${JSON.stringify(m.offenders)}`,
            )
          }
          return { details: m, evidence: [file] }
        } finally {
          await ctx.close()
        }
      })
    }
  }

  return s.finish()
}
