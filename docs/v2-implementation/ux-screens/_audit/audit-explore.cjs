/* UX review – /explore desktop structural, interaction, dialog and a11y audit. Read-only except like toggle reverted + one submission. */
const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')

const BASE = process.env.UX_BASE || 'http://127.0.0.1:3100'
const OUT = path.join(__dirname, '..')
const AXE = fs.readFileSync('D:/BZTEST-网站项目/site/node_modules/axe-core/axe.min.js', 'utf8')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const report = { base: BASE, at: new Date().toISOString(), steps: {} }

const st = (page) => page.evaluate(() => {
  const t = document.querySelector('[data-explore-state]')?.textContent || ''
  const o = {}
  for (const p of t.split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1) }
  o.cards = document.querySelectorAll('#galleryGrid .work-card').length
  o.status = (document.querySelector('#galleryStatus')?.textContent || '').replace(/\s+/g, ' ').trim()
  o.url = location.pathname + location.search
  o.locked = document.documentElement.classList.contains('fg-scroll-locked')
  return o
})
async function waitState(page, key, value, timeout = 8000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) {
    const s = await st(page)
    if (s[key] === String(value)) return s
    await page.waitForTimeout(120)
  }
  throw new Error(`waitState timeout ${key}=${value}; got ` + JSON.stringify(await st(page)))
}
async function shot(page, name, opts = {}) { await page.screenshot({ path: path.join(OUT, name), ...opts }) }
async function axe(page, ctxSel) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: AXE })
  return page.evaluate(async (sel) => {
    const context = sel ? { include: [[sel]] } : document
    const r = await window.axe.run(context, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })
    return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, nodes: v.nodes.slice(0, 8).map(n => ({ target: n.target.join(' '), html: (n.html || '').slice(0, 200), summary: (n.failureSummary || '').replace(/\n/g, ' ').slice(0, 280) })) }))
  }, ctxSel || null).catch(e => ({ error: String(e) }))
}
async function stable(page, ms = 500) { await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {}); await page.waitForTimeout(ms) }

async function collectPage(page) {
  return page.evaluate(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' }
    const nameOf = (el) => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim()
    const interactives = [...document.querySelectorAll('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(vis)
    const nameless = interactives.filter(el => !nameOf(el)).map(el => el.outerHTML.slice(0, 160))
    const imgs = [...document.querySelectorAll('img')]
    const hiddenImgs = imgs.filter(i => !vis(i))
    const broken = imgs.filter(i => vis(i) && (!i.complete || i.naturalWidth === 0)).map(i => i.getAttribute('src'))
    const missingAlt = imgs.filter(i => !i.hasAttribute('alt')).map(i => i.getAttribute('src'))
    const bodyText = document.body.innerText.replace(/\s+/g, ' ')
    const overs = [...document.querySelectorAll('body *')].filter(el => { if (!vis(el)) return false; const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 }).slice(0, 20).map(el => ({ tag: el.tagName, cls: String(el.className).slice(0, 60), left: Math.round(el.getBoundingClientRect().left), right: Math.round(el.getBoundingClientRect().right) }))
    return {
      title: document.title, lang: document.documentElement.lang, h1: [...document.querySelectorAll('h1')].map(e => e.innerText.replace(/\s+/g, ' ').trim()), h1Count: document.querySelectorAll('h1').length,
      h2: [...document.querySelectorAll('h2')].map(e => e.innerText.replace(/\s+/g, ' ').trim()),
      h3: [...document.querySelectorAll('h3')].map(e => e.innerText.replace(/\s+/g, ' ').trim()).slice(0, 30),
      headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')].map(e => e.tagName + ':' + (e.getAttribute('aria-level') || '') + ' ' + e.innerText.replace(/\s+/g, ' ').trim().slice(0, 42)),
      fonts: { status: document.fonts.status, ancient: document.fonts.check('40px "Fuguang Ancient"'), serif: document.fonts.check('16px "Fuguang Serif"'), sans: document.fonts.check('16px "Fuguang Sans"'), loaded: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight) },
      fontOf: { h1: getComputedStyle(document.querySelector('h1')).fontFamily, h2: getComputedStyle(document.querySelector('h2')).fontFamily, body: getComputedStyle(document.body).fontFamily },
      overflow: { innerW: innerWidth, scrollW: document.documentElement.scrollWidth, innerH: innerHeight, scrollH: document.documentElement.scrollHeight, overs },
      images: { total: imgs.length, visible: imgs.length - hiddenImgs.length, broken, missingAlt, emptyAlt: imgs.filter(i => i.getAttribute('alt') === '').length },
      interactives: interactives.length, nameless,
      counts: { '36': (bodyText.match(/36/g) || []).length, '20': (bodyText.match(/20/g) || []).length, '16': (bodyText.match(/16/g) || []).length, '8': (bodyText.match(/8/g) || []).length },
      forbidden: bodyText.match(/.{0,18}(4K|8K|2K|2160|3840|4:3|2:3|3:2).{0,18}/g) || [],
      resText: { p: (bodyText.match(/1080×1920|1080 × 1920/g) || []).length, d: (bodyText.match(/1920×1080|1920 × 1080/g) || []).length },
      stats: [...document.querySelectorAll('[data-stat]')].map(e => ({ k: e.getAttribute('data-stat'), v: e.innerText.replace(/\s+/g, ' ').trim() })),
      deviceTabs: [...document.querySelectorAll('#deviceTabs button')].map(b => b.innerText.replace(/\s+/g, ' ').trim() + '|' + b.getAttribute('aria-pressed')),
      sectionIds: [...document.querySelectorAll('main section[id], main > div[id]')].map(e => e.id),
      header: (() => { const h = document.querySelector('#siteHeader, .site-header'); if (!h) return null; const r = h.getBoundingClientRect(); return { h: Math.round(r.height), pos: getComputedStyle(h).position } })(),
      heroTitleBox: (() => { const e = document.querySelector('#heroTitle'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), font: getComputedStyle(e).fontFamily, size: getComputedStyle(e).fontSize } })(),
    }
  })
}

async function main() {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const logs = { console: [], pageerror: [], failed: [] }
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.console.push(m.type() + ': ' + m.text().slice(0, 300)) })
  page.on('pageerror', e => logs.pageerror.push(String(e).slice(0, 500)))
  page.on('requestfailed', r => logs.failed.push(r.url().slice(0, 200) + ' :: ' + (r.failure()?.errorText || '')))

  await page.goto(BASE + '/explore', { waitUntil: 'load', timeout: 60000 })
  await page.waitForSelector('[data-explore-state]', { timeout: 20000 })
  await stable(page, 1200)
  report.steps.initial = { ...(await collectPage(page)), state: await st(page), logs: JSON.parse(JSON.stringify(logs)) }
  await shot(page, 'explore-desktop-hero.png')
  await shot(page, 'explore-desktop-full.png', { fullPage: true })

  // per-section screenshots
  for (const [id, name] of [['featured', 'featured'], ['categories', 'categories'], ['gallery', 'library'], ['ranking', 'ranking'], ['collections', 'collections'], ['about', 'about']]) {
    await page.evaluate((id) => { const e = document.getElementById(id); if (e) window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 70) }, id)
    await page.waitForTimeout(450)
    await shot(page, `explore-desktop-${name}.png`)
  }
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300)

  // axe initial
  report.steps.axeInitial = await axe(page)

  // ---- filters ----
  await page.evaluate(() => { const e = document.getElementById('gallery'); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 70) })
  await page.waitForTimeout(300)
  await page.locator('#deviceTabs [data-device="phone"]').click()
  report.steps.phone = await waitState(page, 'device', 'phone')
  await page.waitForTimeout(400)
  await shot(page, 'explore-desktop-phone-filter.png')
  await page.locator('#categoryChips [data-value="guofeng"]').click()
  await page.waitForTimeout(250)
  await page.locator('#colorChips [data-value="red"]').click()
  report.steps.phoneGuofengRed = await waitState(page, 'total', 6)
  await page.waitForTimeout(500)
  report.steps.phoneGuofengRedTitles = await page.evaluate(() => [...document.querySelectorAll('#galleryGrid .work-card')].map(c => (c.querySelector('.work-title')?.innerText || '').trim()))
  report.steps.phoneGuofengRedExtra = await page.evaluate(() => ({
    status: document.querySelector('#galleryStatus')?.innerText.replace(/\s+/g, ' ').trim(),
    gridHidden: document.querySelector('#galleryGrid')?.hidden,
    dataCount: document.querySelector('#galleryGrid')?.getAttribute('data-count'),
    dataShown: document.querySelector('#galleryGrid')?.getAttribute('data-shown'),
    clearVisible: !!document.querySelector('#clearFilters') && !document.querySelector('#clearFilters').hidden,
    loadMoreHidden: document.querySelector('#loadMore')?.hidden,
    endHidden: document.querySelector('#galleryEnd')?.hidden,
    pressed: [...document.querySelectorAll('#categoryChips button[aria-pressed="true"], #colorChips button[aria-pressed="true"], #deviceTabs button[aria-pressed="true"]')].map(b => b.innerText.replace(/\s+/g, ' ').trim()),
  }))
  await shot(page, 'explore-desktop-filter-active.png')
  await page.locator('#clearFilters').click()
  report.steps.afterClear = await waitState(page, 'total', 36)

  // ---- search ----
  await page.locator('#searchInput').fill('天空列车')
  await page.locator('#gallerySearch button[type="submit"]').click()
  await page.waitForTimeout(600)
  report.steps.searchSkyTrain = { ...(await st(page)), titles: await page.evaluate(() => [...document.querySelectorAll('#galleryGrid .work-card .work-title')].map(e => e.innerText.trim())) }
  await shot(page, 'explore-desktop-search-train.png')
  await page.locator('#searchInput').fill('zzzzzz不存在的壁纸')
  await page.locator('#gallerySearch button[type="submit"]').click()
  await waitState(page, 'total', 0)
  await page.waitForTimeout(400)
  report.steps.empty = await page.evaluate(() => ({
    state: document.querySelector('[data-explore-state]')?.textContent,
    emptyHidden: document.querySelector('#galleryEmpty')?.hidden,
    emptyText: document.querySelector('#galleryEmpty')?.innerText.replace(/\s+/g, ' ').trim(),
    gridHidden: document.querySelector('#galleryGrid')?.hidden,
    status: document.querySelector('#galleryStatus')?.innerText.trim(),
    loadMoreHidden: document.querySelector('#loadMore')?.hidden, endHidden: document.querySelector('#galleryEnd')?.hidden,
    focus: document.activeElement?.id,
  }))
  await page.evaluate(() => { const e = document.getElementById('gallery'); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 70) })
  await page.waitForTimeout(300)
  await shot(page, 'explore-desktop-empty.png')
  await page.locator('#emptyReset').click()
  report.steps.afterEmptyReset = await waitState(page, 'total', 36)

  // ---- load more ----
  await page.waitForTimeout(300)
  report.steps.loadMore0 = await st(page)
  await page.locator('#loadMore').click()
  report.steps.loadMore1 = await waitState(page, 'shown', 24)
  await page.waitForTimeout(400)
  report.steps.loadMore1Extra = await page.evaluate(() => ({ hint: document.querySelector('#loadMoreHint')?.innerText.trim(), status: document.querySelector('#galleryStatus')?.innerText.trim(), endHidden: document.querySelector('#galleryEnd')?.hidden }))
  await page.locator('#loadMore').click()
  await page.waitForTimeout(500)
  report.steps.loadMore2 = await st(page)
  report.steps.loadMore2Extra = await page.evaluate(() => ({ loadMoreHidden: document.querySelector('#loadMore')?.hidden, endHidden: document.querySelector('#galleryEnd')?.hidden, endText: document.querySelector('#galleryEnd')?.innerText.replace(/\s+/g, ' ').trim(), status: document.querySelector('#galleryStatus')?.innerText.trim() }))
  await page.evaluate(() => { const e = document.getElementById('galleryEnd'); e?.scrollIntoView({ block: 'center' }) })
  await page.waitForTimeout(500)
  await shot(page, 'explore-desktop-all-loaded.png')

  // ---- sort ----
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(200)
  await page.locator('#sortSelect').selectOption('new')
  await page.waitForTimeout(500)
  report.steps.sortNew = await st(page)
  await page.locator('#sortSelect').selectOption('hot')
  await page.waitForTimeout(300)

  // ---- keyboard shortcut / ----
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.locator('h1').click().catch(() => {})
  await page.keyboard.press('/')
  await page.waitForTimeout(650)
  report.steps.slashShortcut = await page.evaluate(() => ({ active: document.activeElement?.id, hash: location.hash, scrollY: Math.round(scrollY) }))
  await page.keyboard.press('Escape')
  await page.evaluate(() => { window.scrollTo(0, 0); document.activeElement?.blur?.() })
  await page.keyboard.press('Control+k'); await page.waitForTimeout(650)
  report.steps.ctrlK = await page.evaluate(() => ({ active: document.activeElement?.id, hash: location.hash }))

  // ---- dialog ----
  await page.goto(BASE + '/explore', { waitUntil: 'load', timeout: 60000 })
  await page.waitForSelector('[data-explore-state]'); await stable(page, 900)
  const firstSlug = await page.evaluate(() => document.querySelector('#galleryGrid .work-open')?.getAttribute('data-open-work'))
  await page.locator('#galleryGrid .work-open').first().click()
  await page.waitForSelector('#workDialog[open]', { timeout: 8000 })
  await page.waitForTimeout(900)
  report.steps.dialog = { openedFrom: firstSlug, ...(await page.evaluate(() => {
    const d = document.querySelector('#workDialog'); const r = d.getBoundingClientRect(); const sh = d.querySelector('#wdShell')?.getBoundingClientRect()
    const img = document.querySelector('#wdImage')
    return {
      bbox: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      shell: sh ? { x: Math.round(sh.x), y: Math.round(sh.y), w: Math.round(sh.width), h: Math.round(sh.height) } : null,
      scrollH: d.scrollHeight, clientH: d.clientHeight, scrollW: d.scrollWidth, clientW: d.clientWidth,
      ariaModal: d.getAttribute('aria-modal'), ariaLabelledby: d.getAttribute('aria-labelledby'), role: d.getAttribute('role'), labelledText: document.getElementById(d.getAttribute('aria-labelledby'))?.innerText,
      active: document.activeElement?.id || document.activeElement?.tagName, activeAria: document.activeElement?.getAttribute('aria-label'),
      title: document.querySelector('#wdTitle')?.innerText, sub: document.querySelector('#wdSub')?.innerText, index: document.querySelector('#wdIndex')?.innerText,
      specs: [...document.querySelectorAll('.wd-specs > div')].map(x => x.innerText.replace(/\s+/g, ' ').trim()),
      download: { label: document.querySelector('#wdDownload')?.getAttribute('aria-label'), text: document.querySelector('#wdDownload')?.innerText.replace(/\s+/g, ' ').trim(), href: document.querySelector('#wdDownload')?.getAttribute('href') },
      like: { pressed: document.querySelector('#wdLike')?.getAttribute('aria-pressed'), label: document.querySelector('#wdLike')?.getAttribute('aria-label'), text: document.querySelector('#wdLike')?.innerText.replace(/\s+/g, ' ').trim() },
      img: img ? { alt: img.alt, naturalW: img.naturalWidth, naturalH: img.naturalHeight, complete: img.complete } : null,
      locked: document.documentElement.classList.contains('fg-scroll-locked'),
      bodyOverflow: getComputedStyle(document.body).overflow,
      htmlOverflow: getComputedStyle(document.documentElement).overflow,
      permalink: document.querySelector('.wd-permalink')?.getAttribute('href'),
      prevNext: [document.querySelector('#wdPrev')?.innerText.trim(), document.querySelector('#wdNext')?.innerText.trim()],
      smallFonts: [...d.querySelectorAll('p,small,span,dt,dd,a,button')].filter(e => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && parseFloat(cs.fontSize) < 11 }).length,
    }
  })) }
  await shot(page, 'explore-desktop-dialog.png')
  report.steps.dialogAxe = await axe(page, '#workDialog')

  // arrow nav & wrap
  const t1 = await page.locator('#wdTitle').innerText()
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500)
  const t2 = await page.locator('#wdTitle').innerText()
  const i2 = await page.locator('#wdIndex').innerText()
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(500)
  const t3 = await page.locator('#wdTitle').innerText()
  report.steps.dialogArrows = { t1, t2, i2, t3, changed: t1 !== t2, restored: t1 === t3 }
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(500)
  report.steps.dialogWrap = { title: await page.locator('#wdTitle').innerText(), index: await page.locator('#wdIndex').innerText() }
  // focus trap: Tab x 25 stays inside dialog
  let outside = null
  for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); const inD = await page.evaluate(() => document.querySelector('#workDialog').contains(document.activeElement)); if (!inD && outside === null) outside = await page.evaluate(() => (document.activeElement?.id || document.activeElement?.tagName) + ':' + document.activeElement?.className) }
  report.steps.dialogFocusTrap = { escapedTo: outside }
  // Esc closes + focus restored
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  report.steps.dialogEsc = await page.evaluate(() => ({ open: document.querySelector('#workDialog')?.hasAttribute('open'), locked: document.documentElement.classList.contains('fg-scroll-locked'), active: (document.activeElement?.getAttribute('data-open-work') || document.activeElement?.id || document.activeElement?.tagName) }))
  // backdrop click
  await page.locator('#galleryGrid .work-open').first().click()
  await page.waitForSelector('#workDialog[open]'); await page.waitForTimeout(500)
  await page.mouse.click(30, 450); await page.waitForTimeout(500)
  report.steps.dialogBackdrop = await page.evaluate(() => ({ open: document.querySelector('#workDialog')?.hasAttribute('open'), locked: document.documentElement.classList.contains('fg-scroll-locked'), active: (document.activeElement?.getAttribute('data-open-work') || document.activeElement?.id || document.activeElement?.tagName) }))

  // like toggle & revert
  await page.locator('#galleryGrid .work-open').first().click()
  await page.waitForSelector('#workDialog[open]'); await page.waitForTimeout(600)
  const likeBefore = await page.evaluate(() => ({ text: document.querySelector('#wdLike')?.innerText.replace(/\s+/g, ' ').trim(), pressed: document.querySelector('#wdLike')?.getAttribute('aria-pressed'), label: document.querySelector('#wdLike')?.getAttribute('aria-label') }))
  await page.locator('#wdLike').click(); await page.waitForTimeout(1000)
  const likeAfter = await page.evaluate(() => ({ text: document.querySelector('#wdLike')?.innerText.replace(/\s+/g, ' ').trim(), pressed: document.querySelector('#wdLike')?.getAttribute('aria-pressed'), label: document.querySelector('#wdLike')?.getAttribute('aria-label'), toast: [...document.querySelectorAll('.fg-toast')].map(t => t.innerText.replace(/\s+/g, ' ').trim()) }))
  await shot(page, 'explore-desktop-dialog-liked.png')
  await page.locator('#wdLike').click(); await page.waitForTimeout(1000)
  const likeReverted = await page.evaluate(() => ({ text: document.querySelector('#wdLike')?.innerText.replace(/\s+/g, ' ').trim(), pressed: document.querySelector('#wdLike')?.getAttribute('aria-pressed') }))
  report.steps.like = { likeBefore, likeAfter, likeReverted }
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)

  // dialog from featured
  await page.locator('#featured .feature-open').first().click()
  await page.waitForSelector('#workDialog[open]'); await page.waitForTimeout(600)
  report.steps.dialogFromFeatured = { title: await page.locator('#wdTitle').innerText(), index: await page.locator('#wdIndex').innerText() }
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)

  // ------------------ submit dialog ------------------
  await page.locator('.submit-btn').first().click()
  await page.waitForSelector('#submitDialog[open]', { timeout: 5000 })
  await page.waitForTimeout(400)
  report.steps.submitOpen = await page.evaluate(() => {
    const d = document.querySelector('#submitDialog'); const r = d.getBoundingClientRect()
    return { bbox: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, ariaModal: d.getAttribute('aria-modal'), labelledby: d.getAttribute('aria-labelledby'), active: document.activeElement?.id, scrollH: d.scrollHeight, clientH: d.clientHeight, locked: document.documentElement.classList.contains('fg-scroll-locked') }
  })
  await shot(page, 'explore-desktop-submit.png')
  report.steps.submitAxe = await axe(page, '#submitDialog')
  // empty submit
  await page.locator('#submitSubmit').click(); await page.waitForTimeout(300)
  report.steps.submitEmpty = await page.evaluate(() => ({
    error: document.querySelector('#submitError')?.innerText.trim(), errorHidden: document.querySelector('#submitError')?.hidden, errorRole: document.querySelector('#submitError')?.getAttribute('role'),
    nameInvalid: document.querySelector('#submitName')?.getAttribute('aria-invalid'), nameDescribed: document.querySelector('#submitName')?.getAttribute('aria-describedby'),
    emailInvalid: document.querySelector('#submitEmail')?.getAttribute('aria-invalid'), active: document.activeElement?.id,
  }))
  await shot(page, 'explore-desktop-submit-error.png')
  // bad email
  await page.locator('#submitName').fill('UX 审查')
  await page.locator('#submitEmail').fill('not-an-email')
  await page.locator('#submitSubmit').click(); await page.waitForTimeout(400)
  report.steps.submitBadEmail = await page.evaluate(() => ({ error: document.querySelector('#submitError')?.innerText.trim(), emailInvalid: document.querySelector('#submitEmail')?.getAttribute('aria-invalid'), emailDescribed: document.querySelector('#submitEmail')?.getAttribute('aria-describedby'), active: document.activeElement?.id }))
  // valid submit (may be rate limited by QA traffic)
  await page.locator('#submitEmail').fill('ux-review-' + Date.now() + '@example.com')
  await page.locator('#submitLink').fill('https://example.com/fuguang-ux-review')
  await page.locator('#submitNote').fill('UX 验收测试投稿（可忽略，来自独立审查员）')
  report.steps.submitNoteCounter = await page.evaluate(() => document.querySelector('label[for="submitNote"], .field label')?.innerText?.replace(/\s+/g, ' ').trim())
  await page.locator('#submitSubmit').click()
  await page.waitForTimeout(1600)
  report.steps.submitAfterValid = await page.evaluate(() => ({
    successShown: !!document.querySelector('#submitSuccess'), successHidden: document.querySelector('#submitSuccess')?.hidden, successText: document.querySelector('#submitSuccess')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 240),
    error: document.querySelector('#submitError')?.hidden === false ? document.querySelector('#submitError')?.innerText.trim() : null, active: document.activeElement?.id,
    dialogOpen: document.querySelector('#submitDialog')?.hasAttribute('open'),
  }))
  await shot(page, 'explore-desktop-submit-success.png')
  // close
  if (await page.locator('#submitDone').isVisible().catch(() => false)) await page.locator('#submitDone').click()
  else await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  report.steps.submitClosed = await page.evaluate(() => ({ open: document.querySelector('#submitDialog')?.hasAttribute('open'), locked: document.documentElement.classList.contains('fg-scroll-locked'), active: (document.activeElement?.className || document.activeElement?.id || document.activeElement?.tagName).toString().slice(0, 60) }))

  report.logs = logs
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'audit-explore.json'), JSON.stringify(report, null, 2))
  console.log('OK')
}
main().catch(async e => { console.error('AUDIT FAILED', e); try { fs.writeFileSync(path.join(__dirname, 'audit-explore-partial.json'), JSON.stringify(report, null, 2)) } catch {} ; process.exit(1) })
