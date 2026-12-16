/* UX review — /wallpaper/[slug] detail page audit (desktop 1440, tablet 768, mobile 390) */
const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')
const BASE = process.env.UX_BASE || 'http://127.0.0.1:3100'
const OUT = path.join(__dirname, '..')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const AXE = fs.readFileSync('D:/BZTEST-网站项目/site/node_modules/axe-core/axe.min.js', 'utf8')
const report = { at: new Date().toISOString() }
const J = (o) => JSON.stringify(o)

async function settle(page, ms = 600) {
  await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {})
  await page.waitForTimeout(ms)
}
async function shot(page, name, opts = {}) {
  await page.screenshot({ path: path.join(OUT, name), ...opts })
}
async function axeRun(page, contextSel) {
  await page.evaluate(AXE)
  const res = await page.evaluate(async (sel) => {
    const ctx = sel ? document.querySelector(sel) : document
    const r = await window.axe.run(ctx, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })
    return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, nodes: v.nodes.slice(0, 8).map(n => ({ target: n.target.join(' '), html: (n.html || '').slice(0, 180), summary: (n.failureSummary || '').replace(/\n/g, ' ').slice(0, 260) })) }))
  }, contextSel || null).catch(e => ({ error: String(e) }))
  return res
}
async function scrollWhole(page) {
  await page.evaluate(async () => {
    const step = Math.max(260, Math.round(innerHeight * 0.75))
    const max = document.documentElement.scrollHeight
    for (let y = 0; y < max; y += step) { scrollTo(0, y); await new Promise(r => setTimeout(r, 110)) }
    scrollTo(0, max); await new Promise(r => setTimeout(r, 250))
    scrollTo(0, 0); await new Promise(r => setTimeout(r, 150))
  })
  await page.waitForTimeout(400)
}
async function pageFacts(page, label) {
  return page.evaluate(() => {
    const q = (s) => document.querySelector(s)
    const qa = (s) => [...document.querySelectorAll(s)]
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) } }
    const css = (el, p) => el ? getComputedStyle(el)[p] : null
    const h1 = q('h1')
    const main = q('.wp-image')
    const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
    const texts = (sel) => qa(sel).filter(visible).map(e => (e.innerText || '').replace(/\s+/g, ' ').trim()).slice(0, 50)
    const overflowEls = []
    for (const el of qa('body *')) {
      if (!visible(el)) continue
      const r = el.getBoundingClientRect()
      if (r.right > innerWidth + 1 || r.left < -1) {
        let clipped = false; let p = el.parentElement
        while (p && p !== document.documentElement) { const s = getComputedStyle(p); if (/(hidden|clip|auto|scroll)/.test(s.overflowX + ' ' + s.overflow)) { clipped = true; break } p = p.parentElement }
        if (!clipped && overflowEls.length < 20) overflowEls.push({ tag: el.tagName, cls: String(el.className).slice(0, 50), text: (el.innerText || '').trim().slice(0, 30), left: Math.round(r.left), right: Math.round(r.right) })
      }
    }
    const truncated = []
    for (const el of qa('body *')) {
      if (!visible(el)) continue
      const s = getComputedStyle(el)
      if (s.overflowX === 'hidden' || s.overflow === 'hidden') {
        if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && (el.innerText || '').trim() && el.children.length <= 2 && s.textOverflow !== 'ellipsis' && truncated.length < 15) truncated.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), text: (el.innerText || '').trim().slice(0, 24), sw: el.scrollWidth, cw: el.clientWidth })
      }
    }
    const truncationAncestors = []
    for (const el of qa('h1, h2, h3, p, a, strong, small, dd, dt, li, span')) {
      if (!visible(el) || !(el.innerText || '').trim()) continue
      const r = el.getBoundingClientRect()
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible' && el.clientWidth > 0 && el.children.length === 0 && truncationAncestors.length < 20) truncationAncestors.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), text: (el.innerText || '').trim().slice(0, 30), sw: el.scrollWidth, cw: el.clientWidth, textOverflow: getComputedStyle(el).textOverflow })
    }
    return {
      title: document.title,
      lang: document.documentElement.lang,
      metaDesc: q('meta[name="description"]')?.content?.slice(0, 300) || null,
      og: { title: q('meta[property="og:title"]')?.content || null, image: q('meta[property="og:image"]')?.content || null, imageW: q('meta[property="og:image:width"]')?.content || null, imageH: q('meta[property="og:image:height"]')?.content || null },
      url: location.pathname + location.search,
      h1: h1 ? { text: h1.innerText.trim(), rect: rect(h1), font: css(h1, 'fontFamily'), size: css(h1, 'fontSize'), weight: css(h1, 'fontWeight') } : null,
      headingOutline: qa('h1,h2,h3').filter(visible).map(h => ({ tag: h.tagName, text: h.innerText.replace(/\s+/g, ' ').trim(), id: h.id || null })),
      fonts: { serif: document.fonts.check('16px "Fuguang Serif"'), sans: document.fonts.check('16px "Fuguang Sans"'), status: [...document.fonts].map(f => f.family + ':' + f.status).filter((v, i, a) => a.indexOf(v) === i).join('|'), h1Family: h1 ? getComputedStyle(h1).fontFamily : null, body: getComputedStyle(document.body).fontFamily },
      header: { h: rect(q('.wp-header')), pos: css(q('.wp-header'), 'position') },
      crumbs: texts('.wp-crumbs'),
      current: q('.wp-crumbs [aria-current]')?.textContent || null,
      mainImg: main ? { src: main.currentSrc || main.src, alt: main.alt, natW: main.naturalWidth, natH: main.naturalHeight, rect: rect(main), complete: main.complete, ratio: (rect(main).w / rect(main).h).toFixed(3) } : null,
      figcaption: texts('.wp-caption'),
      viewnote: texts('.wp-viewnote'),
      eyebrow: texts('.wp-info .eyebrow'),
      sub: texts('.wp-sub'),
      author: texts('.wp-author'),
      desc: texts('.wp-desc'),
      tags: texts('.wp-tags li'),
      specs: qa('.wp-specs > div').map(d => ({ dt: d.querySelector('dt')?.textContent, dd: (d.querySelector('dd')?.innerText || '').replace(/\s+/g, ' ').trim(), links: [...d.querySelectorAll('a')].map(a => a.getAttribute('href')) })),
      actions: { download: (() => { const a = q('a.wp-download'); if (!a) return null; return { href: a.getAttribute('href'), download: a.getAttribute('download'), aria: a.getAttribute('aria-label'), text: a.innerText.replace(/\s+/g, ' ').trim(), rect: rect(a) } })(), ret: (() => { const a = q('a.wp-return'); return a ? { href: a.getAttribute('href'), text: a.innerText.trim(), rect: rect(a) } : null })() },
      license: texts('.wp-license'),
      exploreLinks: qa('.wp-explore-links a').map(a => ({ text: a.innerText.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), rect: rect(a) })),
      related: qa('.wp-related-card').map(a => ({ href: a.getAttribute('href'), title: a.querySelector('strong')?.textContent, dev: a.querySelector('.wp-related-device')?.textContent, imgAlt: a.querySelector('img')?.alt, imgW: a.querySelector('img')?.naturalWidth })),
      relatedHead: texts('.wp-related-head h2, .wp-related-head .text-link'),
      endnav: texts('.wp-endnav'),
      footer: texts('.wp-footer'),
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth, scrollH: document.documentElement.scrollHeight, scrollY: Math.round(scrollY),
      overflowEls, truncated, truncationAncestors,
      smallFonts: (() => { const m = {}; for (const el of qa('body *')) { if (!visible(el) || el.children.length) continue; if (!(el.innerText || '').trim()) continue; const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 11) m[fs.toFixed(1)] = (m[fs.toFixed(1)] || 0) + 1 } return m })(),
      bgBlur: css(q('.fg-explore'), 'backgroundColor'),
      htmlClass: document.documentElement.className,
    }
  })
}
async function tapTargets(page) {
  return page.evaluate(() => {
    const sel = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button]'
    const res = []
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el)
      if (r.width < 1 || r.height < 1 || s.visibility === 'hidden' || s.display === 'none') continue
      if (el.closest('[hidden]')) continue
      const name = (el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 34)
      res.push({ tag: el.tagName, cls: String(el.className).slice(0, 34), name, w: +r.width.toFixed(1), h: +r.height.toFixed(1) })
    }
    const below44 = res.filter(x => x.w < 44 || x.h < 44)
    const below24 = res.filter(x => x.w < 24 || x.h < 24)
    const groups = {}
    for (const x of below44) { const k = x.tag + '.' + (x.cls || '-'); (groups[k] = groups[k] || { n: 0, minW: 999, minH: 999, sample: x.name }); groups[k].n++; groups[k].minW = Math.min(groups[k].minW, x.w); groups[k].minH = Math.min(groups[k].minH, x.h) }
    return { total: res.length, below44: below44.length, below24: below24.length, groups, big: res.filter(x => x.w >= 44 && x.h >= 44).map(x => x.tag + ':' + x.name.slice(0, 22) + ' ' + Math.round(x.w) + 'x' + Math.round(x.h)).slice(0, 20) }
  })
}
async function stickyProbe(page) {
  return page.evaluate(async () => {
    const h = document.querySelector('.wp-header'); const m = document.querySelector('.wp-media')
    const read = () => ({ scrollY: Math.round(scrollY), headerTop: Math.round(h.getBoundingClientRect().top), headerBottom: Math.round(h.getBoundingClientRect().bottom), mediaTop: m ? Math.round(m.getBoundingClientRect().top) : null, mediaPos: m ? getComputedStyle(m).position : null })
    const atTop = read()
    scrollTo(0, 700); await new Promise(r => setTimeout(r, 450))
    const after = read()
    scrollTo(0, 0); await new Promise(r => setTimeout(r, 250))
    return { atTop, after700: after }
  })
}
async function tabProbe(page, n = 12, shotName) {
  const out = []
  await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); scrollTo(0, 0) })
  await page.waitForTimeout(200)
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab'); await page.waitForTimeout(60)
    const a = await page.evaluate(() => { const e = document.activeElement; if (!e) return null; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); const visible = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; return { i: null, tag: e.tagName, id: e.id, cls: String(e.className).slice(0, 30), name: (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40), href: e.getAttribute('href') || null, top: Math.round(r.top), inView: visible, outline: s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor, scrollY: Math.round(scrollY) } })
    out.push(a)
    if (i === 0 && shotName) await shot(page, shotName)
  }
  return out
}

async function runViewport(browser, name, opts) {
  const ctx = await browser.newContext(opts)
  const page = await ctx.newPage()
  const errs = []
  page.on('pageerror', e => errs.push('pageerror: ' + String(e).slice(0, 260)))
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)) })
  page.on('response', r => { if (r.status() >= 400) errs.push('http ' + r.status() + ' ' + r.url()) })
  const out = { errs }
  await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' })
  await settle(page, 900)
  out.factsTop = await pageFacts(page, name)
  out.axe = await axeRun(page)
  out.tabs = await tabProbe(page, name === 'desktop' ? 14 : 10, name === 'desktop' ? 'wallpaper-desktop-skip-focus.png' : undefined)
  out.sticky = await stickyProbe(page)
  await shot(page, `wallpaper-${name}-top.png`)
  await scrollWhole(page)
  await shot(page, `wallpaper-${name}-full.png`, { fullPage: true })
  out.afterScroll = await page.evaluate(() => { const imgs = [...document.images].map(i => ({ src: i.currentSrc.split('/').pop(), ok: i.complete && i.naturalWidth > 0, nw: i.naturalWidth, nh: i.naturalHeight, alt: !!i.alt, rectW: Math.round(i.getBoundingClientRect().width) })); return { images: imgs, scrollW: document.documentElement.scrollWidth, innerW: innerWidth, scrollH: document.documentElement.scrollHeight } })
  out.tap = await tapTargets(page)
  // anchor/crumb link validity — collect internal links
  out.links = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')))])
  await ctx.close()
  return out
}

async function followLinks(browser) {
  // verify the derived "更多/同风格/色系" explore links don't dead-end into 0 results
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' })
  await page.waitForSelector('[data-explore-state]', { timeout: 2000 }).catch(() => {})
  const hrefs = await page.evaluate(() => [...document.querySelectorAll('.wp-explore-links a, .wp-related-head a, .wp-specs a, .wp-crumbs a')].map(a => ({ text: a.innerText.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href') })))
  const results = []
  for (const h of hrefs) {
    if (!h.href || !h.href.startsWith('/explore')) continue
    await page.goto(BASE + h.href, { waitUntil: 'load' })
    await page.waitForSelector('[data-explore-state]', { timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(250)
    const state = await page.evaluate(() => { const t = document.querySelector('[data-explore-state]')?.textContent || ''; const o = {}; for (const p of t.split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1) } return { state: o, cards: document.querySelectorAll('#galleryGrid .work-card').length, empty: !document.querySelector('#emptyState')?.hidden } })
    results.push({ text: h.text, href: h.href, ...state })
  }
  await ctx.close()
  return results
}

async function fourOhFour(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const resp = await page.goto(BASE + '/wallpaper/definitely-not-a-real-wallpaper', { waitUntil: 'load' })
  await settle(page, 500)
  await shot(page, 'wallpaper-404-desktop.png')
  const facts = await page.evaluate(() => ({ statusText: document.title, h1: [...document.querySelectorAll('h1')].map(h => h.innerText.trim()), h2: [...document.querySelectorAll('h2')].map(h => h.innerText.trim()).slice(0, 6), body: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 500), links: [...document.querySelectorAll('a[href]')].map(a => ({ text: a.innerText.replace(/\s+/g, ' ').trim().slice(0, 24), href: a.getAttribute('href') })).slice(0, 20), scrollW: document.documentElement.scrollWidth, innerW: innerWidth, htmlClass: document.documentElement.className, bg: getComputedStyle(document.body).backgroundColor }))
  const axe = await axeRun(page)
  await page.screenshot({ path: path.join(OUT, 'wallpaper-404-desktop-full.png'), fullPage: true })
  await ctx.close()
  return { status: resp ? resp.status() : null, facts, axe }
}

async function phoneWork(browser) {
  // 9:16 phone work on mobile + its related links
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)) })
  await page.goto(BASE + '/wallpaper/xuanmao-wangyue', { waitUntil: 'load' })
  await settle(page, 800)
  const facts = await pageFacts(page, 'phone-mobile')
  await shot(page, 'wallpaper-mobile-phone-top.png')
  await scrollWhole(page)
  await shot(page, 'wallpaper-mobile-phone-full.png', { fullPage: true })
  const axe = await axeRun(page)
  await ctx.close()
  return { errs, facts, axe }
}

async function reduced(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' }); await settle(page, 500)
  const r = await page.evaluate(() => ({ matches: matchMedia('(prefers-reduced-motion: reduce)').matches, animations: document.getAnimations().length, scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior, downloadTransition: getComputedStyle(document.querySelector('.wp-download')).transitionDuration, relatedTransition: getComputedStyle(document.querySelector('.wp-related-card')).transitionDuration }))
  await ctx.close()
  return r
}

;(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  try {
    report.desktop = await runViewport(browser, 'desktop', { viewport: { width: 1440, height: 900 } })
    report.tablet = await runViewport(browser, 'tablet', { viewport: { width: 768, height: 1024 } })
    report.mobile = await runViewport(browser, 'mobile', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
    report.phoneMobile = await phoneWork(browser)
    report.links = await followLinks(browser)
    report.fourOhFour = await fourOhFour(browser)
    report.reduced = await reduced(browser)
  } catch (e) { report.error = String(e && e.stack || e) }
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'audit-wallpaper.json'), JSON.stringify(report, null, 2))
  const brief = {}
  for (const k of ['desktop', 'tablet', 'mobile']) { const v = report[k]; if (!v) continue; brief[k] = { errs: v.errs, h1: v.factsTop.h1, headings: v.factsTop.headingOutline, scrollW: v.factsTop.scrollW, innerW: v.factsTop.innerW, scrollH: v.factsTop.scrollH, overflowEls: v.factsTop.overflowEls, truncated: v.factsTop.truncated, trAnc: v.factsTop.truncationAncestors, mainImg: v.factsTop.mainImg, viewnote: v.factsTop.viewnote, actions: v.factsTop.actions, sticky: v.sticky, axe: v.axe, tap: v.tap && { total: v.tap.total, below44: v.tap.below44, below24: v.tap.below24, groups: v.tap.groups }, afterScroll: v.afterScroll, smallFonts: v.factsTop.smallFonts, related: v.factsTop.related, exploreLinks: v.factsTop.exploreLinks, specs: v.factsTop.specs, title: v.factsTop.title, metaDesc: v.factsTop.metaDesc, og: v.factsTop.og } }
  console.log(JSON.stringify({ error: report.error, desktop: brief.desktop && { errs: brief.desktop.errs, title: brief.desktop.title, metaDesc: brief.desktop.metaDesc, og: brief.desktop.og, h1: brief.desktop.h1, headings: brief.desktop.headings, scroll: [brief.desktop.scrollW, brief.desktop.innerW, brief.desktop.scrollH], mainImg: brief.desktop.mainImg, viewnote: brief.desktop.viewnote, actions: brief.desktop.actions, sticky: brief.desktop.sticky, axe: brief.desktop.axe, tap: brief.desktop.tap, overflowEls: brief.desktop.overflowEls, truncated: brief.desktop.truncated, trAnc: brief.desktop.trAnc, related: brief.desktop.related, exploreLinks: brief.desktop.exploreLinks, specs: brief.desktop.specs, smallFonts: brief.desktop.smallFonts, after: brief.desktop.afterScroll }, tablet: brief.tablet && { errs: brief.tablet.errs, h1: brief.tablet.h1, scroll: [brief.tablet.scrollW, brief.tablet.innerW, brief.tablet.scrollH], overflowEls: brief.tablet.overflowEls, trAnc: brief.tablet.trAnc, sticky: brief.tablet.sticky, axe: brief.tablet.axe, tap: { total: brief.tablet.tap.total, below44: brief.tablet.tap.below44, below24: brief.tablet.tap.below24, groups: brief.tablet.tap.groups }, mainImg: brief.tablet.mainImg, actions: brief.tablet.actions }, mobile: brief.mobile && { errs: brief.mobile.errs, h1: brief.mobile.h1, scroll: [brief.mobile.scrollW, brief.mobile.innerW, brief.mobile.scrollH], overflowEls: brief.mobile.overflowEls, trAnc: brief.mobile.trAnc, sticky: brief.mobile.sticky, axe: brief.mobile.axe, tap: { total: brief.mobile.tap.total, below44: brief.mobile.tap.below44, below24: brief.mobile.tap.below24, groups: brief.mobile.tap.groups, big: brief.mobile.tap.big }, mainImg: brief.mobile.mainImg, actions: brief.mobile.actions, after: brief.mobile.afterScroll, related: brief.mobile.related, smallFonts: brief.mobile.smallFonts }, phone: report.phoneMobile && { errs: report.phoneMobile.errs, h1: report.phoneMobile.facts.h1, mainImg: report.phoneMobile.facts.mainImg, viewnote: report.phoneMobile.facts.viewnote, specs: report.phoneMobile.facts.specs, scroll: [report.phoneMobile.facts.scrollW, report.phoneMobile.facts.innerW, report.phoneMobile.facts.scrollH], overflow: report.phoneMobile.facts.overflowEls, axe: report.phoneMobile.axe, related: report.phoneMobile.facts.related }, links: report.links, fourOhFour: report.fourOhFour, reduced: report.reduced }, null, 1))
})()
