// v0.3 体验优化回归：字体、Hero 轮播/时钟/桌面图标、Ticker 跳转、2K/4K 档位。
import fs from 'node:fs'
import path from 'node:path'
import {
  Suite,
  assert,
  assertEqual,
  REPO_ROOT,
  attachDiagnostics,
  meaningfulConsoleErrors,
  settle,
  sleep,
  shot,
} from './lib/harness.mjs'

const VIEW = { width: 1440, height: 900 }
const MOBILE = { width: 390, height: 844 }
const FONT = 'Fuguang Display'
const WORKS = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'fuguang', 'works.json'), 'utf8'))
const BY_SLUG = new Map(WORKS.map((w) => [w.slug, w]))
// v0.3 参数化：Ticker 分类/设备/全量计数取自 works.json。
const N_ALL = WORKS.length
const N_PHONE = WORKS.filter((w) => w.device === 'phone').length
const N_CITY = WORKS.filter((w) => w.category === 'city').length
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

function diagProblems(diag) {
  const e = meaningfulConsoleErrors(diag)
  return [...e.pageErrors, ...e.consoleErrors, ...e.failedRequests, ...e.badResponses]
}

async function poll(fn, pred, timeout, label) {
  const start = Date.now()
  let last = null
  let lastErr = null
  while (Date.now() - start < timeout) {
    try {
      last = await fn()
      if (pred(last)) return last
    } catch (err) {
      lastErr = err
    }
    await sleep(150)
  }
  throw new Error(
    `等待超时（${timeout}ms）：${label}；lastErr=${lastErr?.message || ''}；last=${JSON.stringify(last)?.slice(0, 700)}`,
  )
}

async function newCtx(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: VIEW, acceptDownloads: true, ...opts })
  const page = await ctx.newPage()
  const diag = attachDiagnostics(page)
  return { ctx, page, diag }
}

async function heroSnapshot(page) {
  return page.evaluate(() => {
    const d = document.querySelector('[data-hero-preview="desktop"]')
    const p = document.querySelector('[data-hero-preview="phone"]')
    const btn = document.querySelector('#heroAutoplay')
    const clock = document.querySelector('.phone-clock')
    const screen = document.querySelector('.phone-screen')
    const cr = clock?.getBoundingClientRect()
    const sr = screen?.getBoundingClientRect()
    const time = clock?.querySelector('strong')?.textContent?.trim() || ''
    const date = clock?.querySelector('.phone-date')?.textContent?.trim() || ''
    return {
      desk: d?.getAttribute('data-work-slug') || '',
      phone: p?.getAttribute('data-work-slug') || '',
      pausedAria: btn?.getAttribute('aria-pressed') || '',
      pausedData: btn?.getAttribute('data-paused') || '',
      btnLabel: btn?.getAttribute('aria-label') || '',
      date,
      time,
      clockAlign: clock ? getComputedStyle(clock).textAlign : '',
      clockCenterDelta: cr && sr ? Math.round((cr.left + cr.width / 2) - (sr.left + sr.width / 2)) : null,
      icons: [...document.querySelectorAll('.desk-icon-label')].map((e) => e.textContent.trim()),
    }
  })
}

function parseHHMM(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '')
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

async function exploreReady(page, base) {
  await page.goto(`${base}/explore`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await settle(page, 5000)
  await poll(
    () => page.evaluate(() => !!document.querySelector('#gallery [data-slug]')),
    Boolean,
    5000,
    'explore 卡片渲染',
  )
  await page.evaluate(() => document.fonts.ready)
}

async function dialogState(page) {
  return page.evaluate(() => {
    const wd = document.querySelector('#workDialog')
    const dl = wd?.querySelector('#wdDownload')
    return {
      open: !!wd?.open,
      slug: wd?.getAttribute('data-work-slug') || '',
      res: wd?.querySelector('#wdRes')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      meta: wd?.querySelector('#wdDownloadMeta')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      href: dl?.getAttribute('href') || '',
      attr: dl?.getAttribute('download') || '',
      label: dl?.getAttribute('aria-label') || '',
      buttons: [...(wd?.querySelectorAll('.wd-res-btn') || [])].map((b) => ({
        key: b.getAttribute('data-resolution'),
        pressed: b.getAttribute('aria-pressed'),
        text: (b.textContent || '').replace(/\s+/g, ' ').trim(),
      })),
    }
  })
}

async function openWork(page, slug) {
  await page.locator(`#gallery article.work-card[data-slug="${slug}"] a.work-open`).click()
  await poll(async () => {
    const d = await dialogState(page)
    return d.open && d.slug === slug ? d : null
  }, (v) => !!v, 6000, `打开 ${slug} 详情`)
}

export async function runV03Suite({ base, browser }) {
  const s = new Suite(
    'v03',
    'v0.3：站酷庆科黄油体 / Hero 双屏随机轮播+真实时钟+暂停+桌面图标 / Ticker 分类跳转 / 手机 2K+电脑 2K/4K',
  )

  // V03-01 字体三处
  await s.check('V03-01', `/ 的 .gate-title 与 .enter-text strong、/explore 的 .hero h1 均使用 ${FONT} 且字体加载成功`, async () => {
    const { ctx, page, diag } = await newCtx(browser)
    try {
      await page.goto(`${base}/`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await settle(page, 3000)
      const gate = await page.evaluate(async (FONT) => {
        const probe = '浮光宇宙进入宇宙'
        await document.fonts.load(`40px "${FONT}"`, probe)
        const fam = (sel) => getComputedStyle(document.querySelector(sel)).fontFamily
        return {
          loaded: document.fonts.check(`40px "${FONT}"`, probe),
          title: fam('.gate-title'),
          enter: fam('.enter-text strong'),
          titleText: document.querySelector('.gate-title')?.textContent?.trim() || '',
          enterText: normText(document.querySelector('.enter-text strong')?.textContent),
        }
        function normText(s) { return String(s || '').replace(/\s+/g, ' ').trim() }
      }, FONT)
      assert(gate.loaded, `${FONT} 未加载`)
      assert(gate.title.includes(FONT), `gate-title font-family=${gate.title}`)
      assert(gate.enter.includes(FONT), `enter-text strong font-family=${gate.enter}`)
      // .gate-title 里还包含右侧的“星海”印章字；标题本体须是 浮光宇宙
      assert(gate.titleText.startsWith('浮光宇宙'), `gate-title 文案=${gate.titleText}`)
      assert(gate.titleText.includes('星海'), `gate-title 印章字缺失=${gate.titleText}`)
      assert(norm(gate.enterText).includes('进入宇宙'), `enter 文案=${gate.enterText}`)
      const gateShot = await shot(page, 'v03-typography-gate')

      await page.goto(`${base}/explore`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await settle(page, 4000)
      const hero = await page.evaluate(async (FONT) => {
        const probe = '每一屏，都值得一眼惊艳。'
        await document.fonts.load(`40px "${FONT}"`, probe)
        const h = document.querySelector('.hero h1')
        const cs = getComputedStyle(h)
        return {
          loaded: document.fonts.check(`40px "${FONT}"`, probe),
          family: cs.fontFamily,
          weight: cs.fontWeight,
          text: (h.innerText || '').replace(/\s+/g, ' ').trim(),
        }
      }, FONT)
      assert(hero.loaded, `${FONT} 在 /explore 未加载`)
      assert(hero.family.includes(FONT), `hero h1 font-family=${hero.family}`)
      assert(hero.text.includes('每一屏') && hero.text.includes('一眼惊艳'), `hero h1 文案=${hero.text}`)
      const heroShot = await shot(page, 'v03-typography-explore')
      assert(diagProblems(diag).length === 0, `console/page error: ${JSON.stringify(diagProblems(diag)).slice(0, 700)}`)
      return { details: { ...gate, hero }, evidence: [gateShot, heroShot] }
    } finally {
      await ctx.close()
    }
  })

  // V03-02 双屏轮播 + 时钟
  await s.check('V03-02', 'Hero 双屏各自按设备比例随机轮播（换到对应 device 池且不重复）；手机时钟显示当前本地日期与 HH:mm，文字居中', async () => {
    const { ctx, page, diag } = await newCtx(browser)
    try {
      await exploreReady(page, base)
      const before = await heroSnapshot(page)
      assert(BY_SLUG.get(before.desk)?.device === 'desktop', `桌面初始作品应为 desktop: ${before.desk}`)
      assert(BY_SLUG.get(before.phone)?.device === 'phone', `手机初始作品应为 phone: ${before.phone}`)
      assert(before.icons.length === 4, `桌面图标数=${before.icons.length}: ${JSON.stringify(before.icons)}`)
      assert(before.icons.join('|') === '壁纸馆|星图|本期精选|回收站', `桌面图标=${before.icons.join('|')}`)
      assert(/^\d{1,2}月\d{1,2}日 · 星期[一二三四五六日天]$/.test(before.date), `手机日期格式=${before.date}`)
      assert(/^\d{2}:\d{2}$/.test(before.time), `手机时间格式=${before.time}`)
      const nowMin = await page.evaluate(() => {
        const n = new Date()
        return n.getHours() * 60 + n.getMinutes()
      })
      const clockMin = parseHHMM(before.time)
      assert(clockMin !== null && Math.abs(clockMin - nowMin) <= 2, `时钟 ${before.time} 与当前 ${nowMin} 分钟偏差过大`)
      assert(before.clockAlign === 'center', `phone-clock text-align=${before.clockAlign}`)
      assert(Math.abs(before.clockCenterDelta) <= 8, `phone-clock 水平中心偏移 ${before.clockCenterDelta}px（应≤8）`)

      const after = await poll(() => heroSnapshot(page), (v) => v.desk !== before.desk && v.phone !== before.phone, 9000, '双屏各自换图')
      assert(BY_SLUG.get(after.desk)?.device === 'desktop', `轮播后的桌面作品 device 错误: ${after.desk}`)
      assert(BY_SLUG.get(after.phone)?.device === 'phone', `轮播后的手机作品 device 错误: ${after.phone}`)
      assert(after.desk !== before.desk && after.phone !== before.phone, '轮播未换新图')
      assert(diagProblems(diag).length === 0, `console/page error: ${JSON.stringify(diagProblems(diag)).slice(0, 700)}`)
      const file = await shot(page, 'v03-hero-rotated')
      return { details: { before: { desk: before.desk, phone: before.phone, date: before.date, time: before.time, clockCenterDelta: before.clockCenterDelta }, after: { desk: after.desk, phone: after.phone } }, evidence: [file] }
    } finally {
      await ctx.close()
    }
  })

  // V03-03 暂停/继续 + 减动效
  await s.check('V03-03', '#heroAutoplay 可暂停/继续双屏轮播（暂停 7s 不换图，继续后换图）；prefers-reduced-motion 默认暂停', async () => {
    const a = await newCtx(browser)
    try {
      await exploreReady(a.page, base)
      const s0 = await heroSnapshot(a.page)
      assertEqual(s0.pausedAria, 'false', '初始 aria-pressed 应为 false')
      await a.page.locator('#heroAutoplay').click()
      const paused = await poll(() => heroSnapshot(a.page), (v) => v.pausedAria === 'true', 2000, '点击暂停')
      assertEqual(paused.pausedData, '1', 'data-paused 应为 1')
      assert(paused.btnLabel.includes('继续'), `暂停按钮 aria-label=${paused.btnLabel}`)
      await sleep(7000)
      const still = await heroSnapshot(a.page)
      assertEqual(still.desk, paused.desk, '暂停期间桌面不应换图')
      assertEqual(still.phone, paused.phone, '暂停期间手机不应换图')
      await a.page.locator('#heroAutoplay').click()
      await poll(() => heroSnapshot(a.page), (v) => v.pausedAria === 'false', 2000, '点击继续')
      await poll(() => heroSnapshot(a.page), (v) => v.desk !== still.desk && v.phone !== still.phone, 9000, '继续后双屏换图')
      assert(a.diag.pageErrors.length === 0, `console/page error: ${JSON.stringify(a.diag.pageErrors).slice(0, 700)}`)
    } finally {
      await a.ctx.close()
    }
    const b = await newCtx(browser, { reducedMotion: 'reduce' })
    try {
      await exploreReady(b.page, base)
      const r0 = await poll(() => heroSnapshot(b.page), (v) => v.pausedAria === 'true', 3000, '减动效默认暂停')
      await sleep(6500)
      const r1 = await heroSnapshot(b.page)
      assertEqual(r1.desk, r0.desk, 'reduced-motion 下桌面不应自动换图')
      assertEqual(r1.phone, r0.phone, 'reduced-motion 下手机不应自动换图')
      return { details: { pausedFor: '7000ms without change', reducedMotionPaused: r1.pausedAria } }
    } finally {
      await b.ctx.close()
    }
  })

  // V03-04 Ticker
  await s.check('V03-04', 'Ticker 是可点击的 nav（重复视觉组 aria-hidden+tabIndex=-1）；点城市建筑→画廊筛到 3 张并滚到画廊；点设备手机→20 张；点全部→恢复 36 张', async () => {
    const { ctx, page, diag } = await newCtx(browser)
    try {
      await exploreReady(page, base)
      const dom = await page.evaluate(() => {
        const nav = document.querySelector('nav.ticker')
        const btns = [...document.querySelectorAll('nav.ticker [data-ticker-kind]')]
        const groups = [...document.querySelectorAll('nav.ticker .ticker-group')]
        const dup = groups[1]
        return {
          nav: !!nav,
          buttons: btns.length,
          dupHidden: !!dup && dup.getAttribute('aria-hidden') === 'true' && [...dup.querySelectorAll('button')].every((b) => b.tabIndex === -1),
          firstGroup: groups[0]?.querySelectorAll('[data-ticker-kind]').length || 0,
        }
      })
      assert(dom.nav, '没有 nav.ticker')
      assert(dom.buttons >= 22, `Ticker 按钮数量过少: ${dom.buttons}`)
      assert(dom.dupHidden, '重复组按钮应 aria-hidden 且 tabIndex=-1')
      assert(dom.firstGroup >= 11, `首组可交互按钮过少: ${dom.firstGroup}`)

      await page.locator('nav.ticker').hover()
      const hoverPlay = await page.evaluate(() => getComputedStyle(document.querySelector('.ticker-track')).animationPlayState)
      assertEqual(hoverPlay, 'paused', 'hover 时 ticker 应暂停')
      await page.locator('nav.ticker [data-ticker-kind="category"][data-ticker-value="city"]').first().click()
      await poll(
        () => page.evaluate(() => ({
          state: document.querySelector('[data-explore-state]')?.textContent || '',
          status: document.querySelector('#galleryStatus')?.innerText || '',
          search: location.search,
          galleryTop: Math.round(document.querySelector('#gallery').getBoundingClientRect().top),
        })),
        (v) => v.state.includes('category=city') && v.state.includes(`total=${N_CITY}`) && Math.abs(v.galleryTop) <= 160,
        5000,
        '点 Ticker 城市建筑后筛选与滚动',
      ).then((v) => {
        assert(v.search.includes('category=city'), `URL=${v.search}`)
        assert(v.status.includes(String(N_CITY)), `状态栏=${v.status}`)
      })
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await sleep(250)
      await page.locator('nav.ticker').hover()
      await page.locator('nav.ticker [data-ticker-kind="device"][data-ticker-value="phone"]').first().click()
      await poll(
        () => page.evaluate(() => ({
          state: document.querySelector('[data-explore-state]')?.textContent || '',
          search: location.search,
          y: Math.round(scrollY),
        })),
        (v) => v.state.includes('device=phone') && v.state.includes(`total=${N_PHONE}`) && v.y > 500,
        5000,
        '点 Ticker 手机壁纸',
      ).then((v) => assert(v.search.includes('device=phone'), `URL=${v.search}`))

      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await sleep(250)
      await page.locator('nav.ticker').hover()
      await page.locator('nav.ticker [data-ticker-kind="all"]').first().click()
      await poll(
        () => page.evaluate(() => document.querySelector('[data-explore-state]')?.textContent || ''),
        (s) => s.includes('device=all') && s.includes('category=all') && s.includes(`total=${N_ALL}`),
        5000,
        '点 Ticker 全部壁纸',
      )
      // 注意：必须放在所有 hover/click 之后。shot() 的 animations:'disabled' 会让
      // Chromium 的 WAAPI 动画在随后 hover 时不再响应 animation-play-state，造成误报不稳定。
      const tickerShot = await shot(page, 'v03-ticker-after-actions')
      assert(diagProblems(diag).length === 0, `console/page error: ${JSON.stringify(diagProblems(diag)).slice(0, 700)}`)
      return { details: { buttons: dom.buttons, firstGroup: dom.firstGroup, hoverPlay }, evidence: [tickerShot] }
    } finally {
      await ctx.close()
    }
  })

  // V03-05 Dialog resolution switching + real download
  await s.check('V03-05', '详情弹层：桌面默认 4K，切 2K 后 #wdRes/#wdDownloadMeta/href/download/aria-label 同步更新并可下载 2K 文件；手机仅 1080P/2K，默认 2K，切 1080P 回退到主图', async () => {
    const { ctx, page, diag } = await newCtx(browser)
    try {
      await exploreReady(page, base)
      await openWork(page, 'xinghuan-zhihai')
      let d = await dialogState(page)
      assertEqual(d.res, '4K · 3840×2160', '桌面默认档位')
      assertEqual(d.href, '/v2/resolutions/xinghuan-zhihai-4k.webp', '桌面默认 href')
      assertEqual(d.attr, 'xinghuan-zhihai-16x9-4k.webp', '桌面默认 download')
      assertEqual(d.meta, 'WEBP · 4K · 3840×2160', '桌面默认 meta')
      assertEqual(d.label, '下载《星环之海》 4K（3840×2160）', '桌面默认 aria-label')
      assertEqual(d.buttons.map((b) => b.key).join(','), '1080p,2k,4k', '桌面档位列表')
      assertEqual(d.buttons.find((b) => b.pressed === 'true')?.key, '4k', '桌面默认选中')

      await page.locator('#workDialog .wd-res-btn[data-resolution="2k"]').click()
      d = await poll(
        () => dialogState(page),
        (v) => v.href === '/v2/resolutions/xinghuan-zhihai-2k.webp',
        2000,
        '切换到 2K',
      )
      assertEqual(d.res, '2K · 2560×1440', '2K 分辨率文案')
      assertEqual(d.meta, 'WEBP · 2K · 2560×1440', '2K meta')
      assertEqual(d.attr, 'xinghuan-zhihai-16x9-2k.webp', '2K download 属性')
      assertEqual(d.label, '下载《星环之海》 2K（2560×1440）', '2K aria-label')
      assertEqual(d.buttons.find((b) => b.pressed === 'true')?.key, '2k', '2K 应选中')
      const download = page.waitForEvent('download', { timeout: 10000 })
      await page.locator('#wdDownload').click()
      const dl = await download
      assertEqual(dl.suggestedFilename(), 'xinghuan-zhihai-16x9-2k.webp', '2K 实际下载文件名')
      assertEqual(await dl.failure(), null, '2K 下载不应失败')
      const p = await dl.path()
      assert(!!p && fs.statSync(p).size > 10000, `2K 下载文件为空: ${p}`)

      await page.keyboard.press('Escape')
      await poll(() => page.evaluate(() => !document.querySelector('#workDialog')?.open), Boolean, 3000, '关闭弹层')
      await openWork(page, 'xuanmao-wangyue')
      d = await dialogState(page)
      assertEqual(d.buttons.map((b) => b.key).join(','), '1080p,2k', '手机档位列表')
      assertEqual(d.buttons.find((b) => b.pressed === 'true')?.key, '2k', '手机默认 2K')
      assertEqual(d.res, '2K · 1440×2560', '手机默认分辨率')
      assertEqual(d.href, '/v2/resolutions/xuanmao-wangyue-2k.webp', '手机默认 href')
      await page.locator('#workDialog .wd-res-btn[data-resolution="1080p"]').click()
      d = await poll(() => dialogState(page), (v) => v.href === '/v2/gallery/xuanmao-wangyue.webp', 2000, '切回 1080P')
      assertEqual(d.res, '1080P · 1080×1920', '手机 1080P 文案')
      assertEqual(d.attr, 'xuanmao-wangyue-9x16-1080p.webp', '手机 1080P download 属性')
      assertEqual(d.meta, 'WEBP · 1080P · 1080×1920', '手机 1080P meta')
      assert(diagProblems(diag).length === 0, `console/page error: ${JSON.stringify(diagProblems(diag)).slice(0, 700)}`)
      return { details: { desktop: '4K default → 2K switched', phone: '2K default → 1080P switched', downloaded: dl.suggestedFilename() } }
    } finally {
      await ctx.close()
    }
  })

  // V03-06 Detail page resolution picker
  await s.check('V03-06', '详情页：桌面三档默认 4K，切 2K 后 #wpDownload href/download/文案/aria-label 更新并真实下载；手机只有 1080P+2K', async () => {
    const { ctx, page, diag } = await newCtx(browser)
    try {
      await page.goto(`${base}/wallpaper/xinghuan-zhihai`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await settle(page, 4000)
      const read = () =>
        page.evaluate(() => {
          const a = document.querySelector('#wpDownload')
          return {
            res: a?.querySelector('.wp-download-text small')?.textContent?.replace(/\s+/g, ' ').trim() || '',
            text: a?.querySelector('strong')?.textContent?.trim() || '',
            href: a?.getAttribute('href') || '',
            attr: a?.getAttribute('download') || '',
            label: a?.getAttribute('aria-label') || '',
            buttons: [...document.querySelectorAll('.wp-res-btn')].map((b) => ({
              key: b.getAttribute('data-resolution'),
              pressed: b.getAttribute('aria-pressed'),
            })),
            status: document.querySelector('#wpDownloadStatus')?.textContent?.trim() || '',
          }
        })
      let d = await read()
      assertEqual(d.buttons.map((b) => b.key).join(','), '1080p,2k,4k', '详情页桌面档位')
      assertEqual(d.buttons.find((b) => b.pressed === 'true')?.key, '4k', '详情页默认选中 4K')
      assertEqual(d.href, '/v2/resolutions/xinghuan-zhihai-4k.webp', '详情页默认 href')
      assertEqual(d.attr, 'xinghuan-zhihai-16x9-4k.webp', '详情页默认 download')
      assertEqual(d.text, '下载 4K 壁纸', '详情页默认按钮文案')
      assertEqual(d.label, '下载《星环之海》 4K（3840×2160）', '详情页默认 aria-label')
      await page.locator('.wp-res-btn[data-resolution="2k"]').click()
      d = await poll(read, (v) => v.href === '/v2/resolutions/xinghuan-zhihai-2k.webp', 2000, '详情页切 2K')
      assertEqual(d.text, '下载 2K 壁纸', '详情页 2K 按钮文案')
      assertEqual(d.attr, 'xinghuan-zhihai-16x9-2k.webp', '详情页 2K download')
      assertEqual(d.label, '下载《星环之海》 2K（2560×1440）', '详情页 2K aria-label')
      assert(d.res.includes('2560×1440') && d.res.includes('xinghuan-zhihai-16x9-2k.webp'), `详情页 2K small=${d.res}`)
      const download = page.waitForEvent('download', { timeout: 10000 })
      await page.locator('#wpDownload').click()
      const dl = await download
      assertEqual(dl.suggestedFilename(), 'xinghuan-zhihai-16x9-2k.webp', '详情页 2K 实际下载文件名')
      assertEqual(await dl.failure(), null, '详情页 2K 下载不应失败')
      await poll(read, (v) => v.status.includes('已开始下载') && v.text === '下载 2K 壁纸', 4000, '详情页下载状态')

      await page.goto(`${base}/wallpaper/xuanmao-wangyue`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await settle(page, 4000)
      d = await read()
      assertEqual(d.buttons.map((b) => b.key).join(','), '1080p,2k', '详情页手机档位')
      assertEqual(d.buttons.find((b) => b.pressed === 'true')?.key, '2k', '详情页手机默认 2K')
      assert(diagProblems(diag).length === 0, `console/page error: ${JSON.stringify(diagProblems(diag)).slice(0, 700)}`)
      return { details: { desktop: '3 tiers, 4K→2K, real download ok', phone: '2 tiers, default 2K', downloaded: dl.suggestedFilename() } }
    } finally {
      await ctx.close()
    }
  })

  // V03-07 API + files
  await s.check('V03-07', '下载 API 的 res 参数：桌面 2K/4K 与手机 2K 尺寸/文件名/URL 正确；手机 4K 与非法档位 400 INVALID_QUERY；无参仍是 1080P 主图；52 个变体文件像素与规格一致', async () => {
    const call = async (slug, q = '') => {
      const r = await fetch(`${base}/api/works/${slug}/download${q}`, { method: 'POST' })
      return { status: r.status, body: await r.json() }
    }
    const a = await call('tianque-xuanyu', '?res=2k')
    assertEqual(a.status, 200, 'desktop 2K status')
    assertEqual(a.body.url, '/v2/resolutions/tianque-xuanyu-2k.webp', 'desktop 2K url')
    assertEqual(a.body.filename, 'tianque-xuanyu-16x9-2k.webp', 'desktop 2K filename')
    assertEqual(a.body.width, 2560, 'desktop 2K width')
    assertEqual(a.body.height, 1440, 'desktop 2K height')
    const b = await call('tianque-xuanyu', '?res=4k')
    assertEqual(b.status, 200, 'desktop 4K status')
    assertEqual(b.body.url, '/v2/resolutions/tianque-xuanyu-4k.webp', 'desktop 4K url')
    assertEqual(b.body.filename, 'tianque-xuanyu-16x9-4k.webp', 'desktop 4K filename')
    assertEqual(b.body.width, 3840, 'desktop 4K width')
    assertEqual(b.body.height, 2160, 'desktop 4K height')
    const c = await call('xuanmao-wangyue', '?res=2k')
    assertEqual(c.status, 200, 'phone 2K status')
    assertEqual(c.body.url, '/v2/resolutions/xuanmao-wangyue-2k.webp', 'phone 2K url')
    assertEqual(c.body.filename, 'xuanmao-wangyue-9x16-2k.webp', 'phone 2K filename')
    assertEqual(c.body.width, 1440, 'phone 2K width')
    assertEqual(c.body.height, 2560, 'phone 2K height')
    const d = await call('xuanmao-wangyue', '?res=4k')
    assertEqual(d.status, 400, 'phone 4K should be 400')
    assertEqual(d.body?.error?.code, 'INVALID_QUERY', `phone 4K error=${JSON.stringify(d.body)}`)
    const e = await call('tianque-xuanyu', '?res=potato')
    assertEqual(e.status, 400, 'invalid res should be 400')
    assertEqual(e.body?.error?.code, 'INVALID_QUERY', `invalid res error=${JSON.stringify(e.body)}`)
    const f = await call('tianque-xuanyu')
    assertEqual(f.status, 200, 'no-res default status')
    assertEqual(f.body.url, '/v2/gallery/tianque-xuanyu.webp', 'no-res url stays base image')
    assertEqual(f.body.width, 1920, 'no-res width')
    assertEqual(f.body.height, 1080, 'no-res height')
    const file = await fetch(`${base}${b.body.url}`)
    assertEqual(file.status, 200, '4K 变体静态文件 HTTP')
    assert((file.headers.get('content-type') || '').includes('image/webp'), `4K content-type=${file.headers.get('content-type')}`)
    assert((await file.arrayBuffer()).byteLength > 100000, '4K 变体文件应非空')

    const sharpMod = await import('sharp')
    const sharp = sharpMod.default
    const dir = path.join(REPO_ROOT, 'public', 'v2', 'resolutions')
    let checked = 0
    for (const w of WORKS) {
      const targets = w.device === 'phone'
        ? [{ key: '2k', width: 1440, height: 2560 }]
        : [{ key: '2k', width: 2560, height: 1440 }, { key: '4k', width: 3840, height: 2160 }]
      for (const t of targets) {
        const filePath = path.join(dir, `${w.slug}-${t.key}.webp`)
        assert(fs.existsSync(filePath), `缺文件 ${path.basename(filePath)}`)
        const meta = await sharp(filePath).metadata()
        assertEqual(`${meta.width}x${meta.height}`, `${t.width}x${t.height}`, `${w.slug}-${t.key} 像素`)
        assert(fs.statSync(filePath).size > 20000, `${w.slug}-${t.key} 文件过小`)
        checked++
      }
    }
    assertEqual(checked, WORKS.filter((w) => w.device === 'phone').length + WORKS.filter((w) => w.device === 'desktop').length * 2, '变体数量')
    assertEqual(fs.readdirSync(dir).filter((n) => n.endsWith('.webp')).length, checked, 'resolutions 目录 WebP 文件数')
    return { details: { desktop2K: a.body.filename, desktop4K: b.body.filename, phone2K: c.body.filename, invalidCode: d.body.error.code, filesChecked: checked } }
  })

  // V03-08 Mobile hero regressions
  await s.check('V03-08', '390×844：手机时钟仍居中、暂停按钮可见、桌面图标存在、Hero 横向溢出为 0', async () => {
    const { ctx, page, diag } = await newCtx(browser, { viewport: MOBILE })
    try {
      await exploreReady(page, base)
      const info = await page.evaluate(() => {
        const clock = document.querySelector('.phone-clock')
        const screen = document.querySelector('.phone-screen')
        const cr = clock.getBoundingClientRect()
        const sr = screen.getBoundingClientRect()
        const btn = document.querySelector('#heroAutoplay')?.getBoundingClientRect()
        return {
          delta: Math.round((cr.left + cr.width / 2) - (sr.left + sr.width / 2)),
          align: getComputedStyle(clock).textAlign,
          btnVisible: !!btn && btn.width > 0 && btn.height > 0,
          icons: document.querySelectorAll('.desk-icon').length,
          overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
          time: clock.querySelector('strong')?.textContent?.trim() || '',
        }
      })
      assert(Math.abs(info.delta) <= 8, `390 时钟中心偏移 ${info.delta}px`)
      assertEqual(info.align, 'center', '390 时钟居中')
      assert(info.btnVisible, '390 暂停按钮应可见')
      assert(info.icons === 4, `390 桌面图标数=${info.icons}`)
      assert(info.overflow <= 1, `390 横向溢出 ${info.overflow}px`)
      assert(/^\d{2}:\d{2}$/.test(info.time), `390 时钟时间=${info.time}`)
      const file = await shot(page, 'v03-hero-mobile')
      assert(diagProblems(diag).length === 0, `console/page error: ${JSON.stringify(diagProblems(diag)).slice(0, 700)}`)
      return { details: info, evidence: [file] }
    } finally {
      await ctx.close()
    }
  })

  return s.finish()
}
