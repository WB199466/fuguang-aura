// SEO 基线回归：robots.txt / sitemap.xml / canonical / Open Graph / JSON-LD / 404。
// 纯 HTTP + sharp 读图尺寸，不依赖浏览器。
import fs from 'node:fs'
import path from 'node:path'
import { Suite, assert, assertEqual, REPO_ROOT } from './lib/harness.mjs'

const ORIGIN = 'https://fuguang.art'
const WORKS = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'fuguang', 'works.json'), 'utf8'))
const SITE = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'fuguang', 'site.json'), 'utf8'))

// v0.3：sitemap 追加已发布（approved）的每日主题；draft 不计入。
const DAILY_INDEX = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'fuguang', 'daily', 'index.json'), 'utf8'))
const DAILY_DATES = (DAILY_INDEX.entries || []).filter((e) => e.status === 'approved' && !e.demo).map((e) => e.date)
const DAILY_LOCS = DAILY_DATES.length ? ['/daily', ...DAILY_DATES.map((d) => `/daily/${d}`)] : []

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`))
  return m ? m[1].replace(/&amp;/g, '&') : null
}

function linkHref(html, rel) {
  for (const tag of html.match(/<link\b[^>]*>/g) || []) {
    if (attr(tag, 'rel') === rel) return attr(tag, 'href')
  }
  return null
}

function metaContent(html, key) {
  for (const tag of html.match(/<meta\b[^>]*>/g) || []) {
    if (attr(tag, 'property') === key || attr(tag, 'name') === key) return attr(tag, 'content')
  }
  return null
}

function jsonLd(html) {
  return [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
}

const isoDate = (date) => date.replace(/\./g, '-')
// Next 的 metadataBase 对 '/' 会输出不带尾斜杠的 https://fuguang.art（等价 URL）
const normUrl = (u) => (u || '').replace(/\/+$/, '')

async function get(base, pathname) {
  const res = await fetch(base + pathname)
  return { res, text: await res.text() }
}

export async function runSeoSuite({ base }) {
  const s = new Suite('seo', 'SEO 基线：robots.txt / sitemap.xml / canonical / Open Graph / JSON-LD / 404 noindex')

  // SEO-01 robots.txt
  await s.check('SEO-01', 'robots.txt：200 text/plain，允许全站、排除 /api/、声明 sitemap host', async () => {
    const { res, text } = await get(base, '/robots.txt')
    assertEqual(res.status, 200, 'robots 状态码')
    assert((res.headers.get('content-type') || '').includes('text/plain'), `content-type=${res.headers.get('content-type')}`)
    for (const needle of [
      'User-Agent: *',
      'Allow: /',
      'Disallow: /api/',
      `Host: ${ORIGIN}`,
      `Sitemap: ${ORIGIN}/sitemap.xml`,
    ]) {
      assert(text.includes(needle), `robots 缺 ${needle}`)
    }
    return { details: { contentType: res.headers.get('content-type') } }
  })

  // SEO-02 sitemap.xml
  await s.check('SEO-02', `sitemap.xml：200 XML，${WORKS.length} 张详情 + 星门/探索${DAILY_LOCS.length ? ` + ${DAILY_LOCS.length} 条每日主题` : ''} = ${WORKS.length + 2 + DAILY_LOCS.length} 条唯一绝对地址`, async () => {
    const { res, text } = await get(base, '/sitemap.xml')
    assertEqual(res.status, 200, 'sitemap 状态码')
    assert((res.headers.get('content-type') || '').includes('xml'), `content-type=${res.headers.get('content-type')}`)
    const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())
    assertEqual(locs.length, WORKS.length + 2 + DAILY_LOCS.length, 'sitemap URL 数')
    assertEqual(new Set(locs).size, locs.length, 'sitemap URL 应唯一')
    assert(locs.includes(`${ORIGIN}/`), '缺星门入口')
    assert(locs.includes(`${ORIGIN}/explore`), '缺探索页')
    for (const work of WORKS) assert(locs.includes(`${ORIGIN}/wallpaper/${work.slug}`), `缺作品 ${work.slug}`)
    for (const p of DAILY_LOCS) assert(locs.includes(`${ORIGIN}${p}`), `缺每日主题 ${p}`)
    if (!DAILY_LOCS.length) assert(!locs.some((l) => l.includes('/daily')), '无 approved 条目时不应收录 /daily')
    for (const loc of locs) assert(loc.startsWith(`${ORIGIN}/`), `非本站 URL: ${loc}`)
    assert(!locs.some((loc) => loc.includes('/api/') || loc.includes('?')), 'sitemap 不应收 API 或查询串地址')
    const lastmods = [...text.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1])
    assertEqual(lastmods.length, locs.length, '每条 URL 应有 lastmod')
    assert(lastmods.every((d) => !Number.isNaN(Date.parse(d))), 'lastmod 应为合法日期')
    const siteUpdated = isoDate(SITE.meta.updated)
    assert(locs.indexOf(`${ORIGIN}/`) === 0, '星门入口应排第一')
    return { details: { locs: locs.length, siteUpdated, firstLastmod: lastmods[0] } }
  })

  // SEO-03 每条 sitemap URL 可达，且 canonical 指回自身
  await s.check('SEO-03', 'sitemap 全部 URL 可达（200），且页面 canonical 都指回自身绝对地址', async () => {
    const { text } = await get(base, '/sitemap.xml')
    const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())
    const rows = await Promise.all(
      locs.map(async (loc) => {
        const url = new URL(loc)
        const res = await fetch(base + url.pathname + url.search)
        const html = await res.text()
        return { loc, status: res.status, canonical: linkHref(html, 'canonical'), title: (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '' }
      }),
    )
    const bad = rows.filter((r) => r.status !== 200)
    assertEqual(bad.length, 0, `非 200: ${bad.map((r) => `${r.loc} ${r.status}`).join(', ')}`)
    const badCanon = rows.filter((r) => normUrl(r.canonical) !== normUrl(r.loc))
    assertEqual(badCanon.length, 0, `canonical 不一致: ${badCanon.slice(0, 3).map((r) => `${r.loc} -> ${r.canonical}`).join(' | ')}`)
    assert(rows.every((r) => r.title.length > 0), '每页应有非空 <title>')
    return { details: { checked: rows.length } }
  })

  // SEO-04 首页 head
  await s.check('SEO-04', '首页：canonical、description、默认 1200×630 OG 图与 twitter:image', async () => {
    const { res, text } = await get(base, '/')
    assertEqual(res.status, 200, '/ 状态码')
    assertEqual(normUrl(linkHref(text, 'canonical')), ORIGIN, '首页 canonical')
    assert((metaContent(text, 'description') || '').length >= 40, 'description 太短')
    assertEqual(metaContent(text, 'og:image'), `${ORIGIN}/v2/og/default.jpg`, 'og:image')
    assertEqual(metaContent(text, 'og:image:width'), '1200', 'og:image:width')
    assertEqual(metaContent(text, 'og:image:height'), '630', 'og:image:height')
    assertEqual(metaContent(text, 'twitter:card'), 'summary_large_image', 'twitter:card')
    assertEqual(metaContent(text, 'twitter:image'), `${ORIGIN}/v2/og/default.jpg`, 'twitter:image')
    return { details: { canonical: `${ORIGIN}/`, ogImage: `${ORIGIN}/v2/og/default.jpg` } }
  })

  // SEO-05 /explore 的筛选查询串统一 canonical 到 /explore
  await s.check('SEO-05', '/explore?category=...&device=... 与裸 /explore 的 canonical 同为 .../explore（去重）', async () => {
    const bare = await get(base, '/explore')
    const filtered = await get(base, '/explore?category=guofeng&device=phone&sort=new')
    assertEqual(linkHref(bare.text, 'canonical'), `${ORIGIN}/explore`, '/explore canonical')
    assertEqual(linkHref(filtered.text, 'canonical'), `${ORIGIN}/explore`, '筛选页 canonical')
    assertEqual(metaContent(filtered.text, 'og:image'), `${ORIGIN}/v2/og/default.jpg`, '筛选页 og:image')
    assert((metaContent(filtered.text, 'description') || '').length >= 20, '筛选页 description 缺失')
    return { details: { canonical: `${ORIGIN}/explore` } }
  })

  // SEO-06 详情页 head：canonical + 作品 OG 图 + Twitter 图
  await s.check('SEO-06', '详情页 canonical / og:image / twitter:image / width·height 与作品一致（手机+电脑各一张）', async () => {
    const picks = [WORKS.find((w) => w.device === 'phone'), WORKS.find((w) => w.device === 'desktop')]
    const details = []
    for (const work of picks) {
      const { res, text } = await get(base, `/wallpaper/${work.slug}`)
      assertEqual(res.status, 200, `${work.slug} 状态码`)
      assertEqual(linkHref(text, 'canonical'), `${ORIGIN}/wallpaper/${work.slug}`, 'canonical')
      assertEqual(metaContent(text, 'og:image'), `${ORIGIN}${work.image}`, 'og:image')
      const [w, h] = work.res.split(/[×x]/).map(Number)
      assertEqual(metaContent(text, 'og:image:width'), String(w), 'og:image:width')
      assertEqual(metaContent(text, 'og:image:height'), String(h), 'og:image:height')
      assertEqual(metaContent(text, 'twitter:image'), `${ORIGIN}${work.image}`, 'twitter:image')
      assertEqual(metaContent(text, 'twitter:card'), 'summary_large_image', 'twitter:card')
      details.push({ slug: work.slug, og: metaContent(text, 'og:image') })
    }
    return { details }
  })

  // SEO-07 详情页 JSON-LD：ImageObject + BreadcrumbList
  await s.check('SEO-07', '详情页 JSON-LD：ImageObject 字段齐全 + 3 级 BreadcrumbList + WebSite SearchAction', async () => {
    const work = WORKS[0]
    const { text } = await get(base, `/wallpaper/${work.slug}`)
    const blocks = jsonLd(text)
    assertEqual(blocks.length, 3, `JSON-LD block 数=${blocks.length}`)
    const image = blocks.find((b) => b['@type'] === 'ImageObject')
    const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList')
    const site = blocks.find((b) => b['@type'] === 'WebSite')
    assert(!!image, '缺 ImageObject')
    assert(!!crumbs, '缺 BreadcrumbList')
    assert(!!site, '缺 WebSite')
    assertEqual(image['@id'], `${ORIGIN}/wallpaper/${work.slug}#image`, 'ImageObject @id')
    assertEqual(image.contentUrl, `${ORIGIN}${work.image}`, 'contentUrl')
    assertEqual(image.thumbnailUrl, `${ORIGIN}${work.thumb}`, 'thumbnailUrl')
    assertEqual(image.name, work.title, 'name')
    assertEqual(image.description, work.desc, 'description')
    assertEqual(image.author?.name, work.author, 'author')
    assertEqual(image.datePublished, isoDate(work.date), 'datePublished')
    const [w, h] = work.res.split(/[×x]/).map(Number)
    assertEqual(image.width, w, 'width')
    assertEqual(image.height, h, 'height')
    assertEqual(image.encodingFormat, 'image/webp', 'encodingFormat')
    assert(image.keywords.includes(work.tags[0]), 'keywords 应含作品标签')
    assertEqual(image.isPartOf?.['@id'], `${ORIGIN}/#website`, 'isPartOf')
    const items = crumbs.itemListElement || []
    assertEqual(items.length, 3, '面包屑级数')
    assertEqual(items[0].item, `${ORIGIN}/explore`, '面包屑 1')
    assertEqual(items[2].item, `${ORIGIN}/wallpaper/${work.slug}`, '面包屑 3')
    assert(items.every((it, i) => it.position === i + 1), 'position 应递增 1..3')
    assertEqual(site.name, SITE.meta.name, 'WebSite name')
    assertEqual(site.potentialAction?.target?.urlTemplate, `${ORIGIN}/explore?q={search_term_string}`, 'SearchAction urlTemplate')
    assertEqual(site.potentialAction?.['query-input'], 'required name=search_term_string', 'query-input')
    return { details: { blocks: blocks.map((b) => b['@type']), crumbItems: items.map((it) => it.name) } }
  })

  // SEO-08 默认 OG 图真实尺寸
  await s.check('SEO-08', '默认 OG 图 /v2/og/default.jpg 存在、image/jpeg、实际 1200×630', async () => {
    const res = await fetch(base + '/v2/og/default.jpg')
    assertEqual(res.status, 200, 'OG 图状态码')
    assert((res.headers.get('content-type') || '').startsWith('image/jpeg'), `content-type=${res.headers.get('content-type')}`)
    const buf = Buffer.from(await res.arrayBuffer())
    assert(buf.length > 50000, `OG 图太小 ${buf.length}`)
    const sharp = (await import('sharp')).default
    const meta = await sharp(buf).metadata()
    assertEqual(meta.width, 1200, 'OG 图宽')
    assertEqual(meta.height, 630, 'OG 图高')
    assertEqual(meta.format, 'jpeg', 'OG 图格式')
    return { details: { bytes: buf.length, width: meta.width, height: meta.height } }
  })

  // SEO-09 404 noindex、无 canonical
  await s.check('SEO-09', '未知 /wallpaper/[id]：404 + robots noindex，且不输出 canonical', async () => {
    const { res, text } = await get(base, '/wallpaper/seo-qa-not-a-real-work')
    assertEqual(res.status, 404, '404 状态码')
    assert((metaContent(text, 'robots') || '').includes('noindex'), '404 应 noindex')
    assertEqual(linkHref(text, 'canonical'), null, '404 不应有 canonical')
    return { details: { robots: metaContent(text, 'robots') } }
  })

  return s.finish()
}
