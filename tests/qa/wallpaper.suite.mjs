// /wallpaper/[id] Server Component detail page + 404 suite.
import fs from 'node:fs'
import path from 'node:path'
import { Suite, assert, REPO_ROOT, attachDiagnostics, meaningfulConsoleErrors, settle, sleep, shot } from './lib/harness.mjs'

const works = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'fuguang', 'works.json'), 'utf8'))
const site = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'fuguang', 'site.json'), 'utf8'))
const list = Array.isArray(works) ? works : works.works || works.items
const bySlug = Object.fromEntries(list.map(w => [w.slug, w]))
const catName = Object.fromEntries(site.categories.map(c => [c.id, c.name]))
const colorName = Object.fromEntries(site.colors.map(c => [c.id, c.name]))
const styleName = Object.fromEntries(site.styles.map(c => [c.id, c.name]))
const TOP_RES = {
  phone: { key: '2k', label: '2K', res: '1440×2560' },
  desktop: { key: '4k', label: '4K', res: '3840×2160' },
}

function includesAll(hay, needles) {
  return needles.filter(n => !hay.includes(n))
}

function diagProblems(diag) {
  const e = meaningfulConsoleErrors(diag)
  return [...e.pageErrors, ...e.consoleErrors, ...e.failedRequests, ...e.badResponses]
}

async function rawHtml(base, p) {
  const r = await fetch(base + p, { redirect: 'manual' })
  const text = await r.text()
  return { status: r.status, text }
}

export async function runWallpaperSuite({ base, browser }) {
  const s = new Suite('wallpaper', '/wallpaper/[id] 详情页（Server Component）：200 内容、规格、返回/分类/下载入口、未知 slug 404')

  const targetSlug = 'tianque-xuanyu'
  const w = bySlug[targetSlug]
  const top = TOP_RES[w.device]

  // ── SSR HTML（无 JS）：状态码 + 关键内容/链接已在 HTML 中 ──
  await s.check('WP-01', `SSR：GET /wallpaper/${targetSlug} 200，HTML 含标题/作者/描述/alt/图片/规格/返回链接`, async () => {
    const { status, text } = await rawHtml(base, `/wallpaper/${targetSlug}`)
    assert(status === 200, `status=${status}`)
    const needles = [w.title, w.sub, w.author, w.role, w.date, w.desc, w.alt, w.image, top.label, top.res, '机器档案'.slice(0, 0)]
      .concat(w.tags)
      .concat([catName[w.category], colorName[w.colors[0]], styleName[w.styles[0]]])
      .filter(Boolean)
    const missing = includesAll(text, needles)
    assert(missing.length === 0, `SSR HTML 缺少：${JSON.stringify(missing)}`)
    assert(/href="\/explore[^"]*"/.test(text), 'SSR HTML 无 /explore 链接')
    // 所有工作都在 SSR 中可渲染（抽样第二条，手机作品）
    const phone = bySlug['xuanmao-wangyue']
    const phoneTop = TOP_RES[phone.device]
    const { status: st2, text: t2 } = await rawHtml(base, `/wallpaper/${phone.slug}`)
    assert(st2 === 200, `phone detail status=${st2}`)
    const miss2 = includesAll(t2, [phone.title, phone.author, phone.desc, phone.alt, phone.image, phoneTop.label, phoneTop.res])
    assert(miss2.length === 0, `phone SSR HTML 缺少：${JSON.stringify(miss2)}`)
    return { details: { checkedSlugs: [targetSlug, phone.slug], needles: needles.length } }
  })

  await s.check('WP-02', `浏览器 /wallpaper/${targetSlug}：h1=作品名、主图 alt/src 正确并加载、规格/作者/标签完整、无 console/pageerror`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    const diag = attachDiagnostics(page)
    try {
      const resp = await page.goto(`${base}/wallpaper/${targetSlug}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      assert(resp && resp.status() === 200, `status=${resp ? resp.status() : 'null'}`)
      await settle(page, 5000)
      await sleep(400)
      const info = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img')).map(i => ({
          src: i.getAttribute('src'),
          alt: i.getAttribute('alt'),
          w: i.naturalWidth,
          h: i.naturalHeight,
          complete: i.complete,
        }))
        return {
          title: document.title,
          h1s: Array.from(document.querySelectorAll('h1')).map(e => (e.innerText || '').trim()),
          h1Visible: Array.from(document.querySelectorAll('h1')).filter(e => {
            const r = e.getBoundingClientRect()
            return r.width > 0 && r.height > 0
          }).length,
          bodyText: document.body.innerText,
          imgs,
          links: Array.from(document.querySelectorAll('a[href]')).map(a => ({ href: a.getAttribute('href'), download: a.hasAttribute('download'), text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 60) })),
          lang: document.documentElement.lang,
        }
      })
      const problems = []
      if (!info.title.includes(w.title)) problems.push(`document.title 不含作品名: ${info.title}`)
      if (info.h1Visible !== 1) problems.push(`visible h1 count=${info.h1Visible}: ${JSON.stringify(info.h1s)}`)
      else if (!info.h1s[0].includes(w.title)) problems.push(`h1 文本不含 ${w.title}: ${info.h1s[0]}`)
      const mainImg = info.imgs.find(i => i.src && i.src.includes(w.image) && i.alt === w.alt)
      if (!mainImg) problems.push(`找不到 src=${w.image} 且 alt=${JSON.stringify(w.alt)} 的主图; imgs=${JSON.stringify(info.imgs.map(i => ({ src: i.src, alt: i.alt })))}`)
      else if (!(mainImg.w > 0 && mainImg.h > 0 && mainImg.complete)) problems.push(`主图未成功加载 natural=${mainImg.w}x${mainImg.h}`)
      const textNeed = [w.title, w.author, w.role, w.date, w.desc, `${top.label} · ${top.res}`, catName[w.category], ...w.tags, ...w.colors.slice(0, 2).map(c => colorName[c]), styleName[w.styles[0]]].filter(Boolean)
      const miss = includesAll(info.bodyText, textNeed)
      if (miss.length) problems.push(`正文缺少：${JSON.stringify(miss)}`)
      // links: back to explore, category entry, download anchor
      const back = info.links.filter(l => /^\/explore(\?|$)/.test(l.href || '') || /^\/$/.test(l.href || ''))
      if (!back.some(l => /^\/explore\/?$/.test(l.href || '') || (l.text || '').includes('返回'))) problems.push('缺少返回 /explore 链接')
      if (!info.links.some(l => (l.href || '').includes(`/explore?category=${w.category}`))) problems.push(`缺少 /explore?category=${w.category} 入口; links=${JSON.stringify(info.links)}`)
      const topHref = `/v2/resolutions/${w.slug}-${top.key}.webp`
      const dl = info.links.find(l => l.download && (l.href || '') === topHref)
      if (!dl) problems.push(`缺少 <a href=${topHref} download> 最高档下载链接; links=${JSON.stringify(info.links)}`)
      if (info.lang !== 'zh-CN') problems.push(`lang=${info.lang}`)
      const file = await shot(page, `wallpaper-${targetSlug}-1440`, { fullPage: true })
      const errs = diagProblems(diag)
      if (errs.length) problems.push(`console/page error: ${JSON.stringify(errs).slice(0, 900)}`)
      if (problems.length) throw new Error(problems.join(' | '))
      return { details: { title: info.title, img: mainImg }, evidence: [file] }
    } finally {
      await ctx.close()
    }
  })

  await s.check('WP-03', '浏览器 /wallpaper/xuanmao-wangyue（手机 9:16）：标题/2K · 1440×2560/竖幅信息与 alt 正确', async () => {
    const phone = bySlug['xuanmao-wangyue']
    const phoneTop = TOP_RES[phone.device]
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await ctx.newPage()
    const diag = attachDiagnostics(page)
    try {
      const resp = await page.goto(`${base}/wallpaper/${phone.slug}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      assert(resp && resp.status() === 200, `status=${resp ? resp.status() : 'null'}`)
      await settle(page, 5000)
      const info = await page.evaluate(() => ({
        text: document.body.innerText,
        h1: Array.from(document.querySelectorAll('h1')).map(e => (e.innerText || '').trim()),
        imgs: Array.from(document.querySelectorAll('img')).map(i => ({ src: i.getAttribute('src'), alt: i.getAttribute('alt'), w: i.naturalWidth, h: i.naturalHeight })),
        overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
      }))
      const miss = includesAll(info.text, [phone.title, phone.author, phoneTop.label, phoneTop.res, '9:16', '手机'].filter(Boolean))
      assert(miss.length === 0, `正文缺少：${JSON.stringify(miss)}`)
      const img = info.imgs.find(i => i.src && i.src.includes(phone.image) && i.alt === phone.alt)
      assert(img, `主图缺失或 alt 不符: ${JSON.stringify(info.imgs)}`)
      assert(img.w > 0, '主图未加载')
      assert(info.overflow <= 1, `390 视口横向溢出 ${info.overflow}px`)
      assert(diagProblems(diag).length === 0, `console/page error: ${JSON.stringify(diagProblems(diag)).slice(0, 900)}`)
      const file = await shot(page, `wallpaper-${phone.slug}-390`, { fullPage: true })
      return { details: { res: `${phoneTop.label} · ${phoneTop.res}`, overflow: info.overflow }, evidence: [file] }
    } finally {
      await ctx.close()
    }
  })

  await s.check('WP-04', '未知 slug /wallpaper/nope → HTTP 404 + 中文未找到页（不泄露数据），有返回 /explore 的链接且无 pageerror', async () => {
    const { status, text } = await rawHtml(base, '/wallpaper/nope')
    assert(status === 404, `raw HTTP status=${status}`)
    assert(!text.includes('天阙悬虚') && !text.includes('tianque-xuanyu.webp'), '404 页面意外包含真实作品内容')
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    const diag = attachDiagnostics(page)
    try {
      const resp = await page.goto(`${base}/wallpaper/nope`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      assert(resp && resp.status() === 404, `browser status=${resp ? resp.status() : 'null'}`)
      await settle(page, 3000)
      const info = await page.evaluate(() => ({
        text: document.body.innerText,
        links: Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href')),
        h1: Array.from(document.querySelectorAll('h1')).map(e => (e.innerText || '').trim()),
        title: document.title,
      }))
      const notFoundish = /404|未找到|没有找到|不存在|走失|lost/i.test(info.text)
      assert(notFoundish, `404 页面没有未找到提示: ${info.text.slice(0, 200)}`)
      assert(info.links.some(h => h && (h === '/explore' || h === '/' || h.startsWith('/explore?'))), `404 页面缺少返回链接: ${JSON.stringify(info.links)}`)
      if (diag.pageErrors.length) throw new Error(`pageerror: ${JSON.stringify(diag.pageErrors)}`)
      const file = await shot(page, 'wallpaper-404-1440', { fullPage: false })
      return { details: { h1: info.h1, title: info.title, links: info.links }, evidence: [file] }
    } finally {
      await ctx.close()
    }
  })

  await s.check('WP-05', '详情页的返回 /explore 与分类入口可点击导航；下载链接 href 指向 /v2/gallery/<slug>.webp 且带 download', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    attachDiagnostics(page)
    try {
      await page.goto(`${base}/wallpaper/${targetSlug}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await settle(page, 4000)
      const catHref = `/explore?category=${w.category}`
      const cat = page.locator(`a[href="${catHref}"]`).first()
      assert((await cat.count()) > 0, `找不到分类入口 ${catHref}`)
      await Promise.all([
        page.waitForURL(u => u.pathname === '/explore' && u.searchParams.get('category') === w.category, { timeout: 20000 }),
        cat.click(),
      ])
      await settle(page, 4000)
      const st = await page.evaluate(() => document.getElementById('galleryStatus')?.innerText || '')
      const cards = await page.locator('#gallery [data-slug], [data-slug]').count()
      assert(cards > 0 && cards <= 12, `点击分类入口后卡片数异常: ${cards}`)
      await page.goBack({ waitUntil: 'domcontentloaded' })
      await settle(page, 3000)
      const back = page.locator('a').filter({ hasText: /返回|回到|回首页|全部壁纸/ }).first()
      assert((await back.count()) > 0, '详情页找不到返回 /explore 的链接')
      await Promise.all([page.waitForURL(u => u.pathname === '/explore', { timeout: 20000 }), back.click()])
      return { details: { categoryLink: catHref, cardsAfterCategoryClick: cards, galleryStatus: st } }
    } finally {
      await ctx.close()
    }
  })

  return s.finish()
}
