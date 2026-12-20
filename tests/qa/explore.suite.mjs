// /explore 首页 & 画廊 E2E（Playwright + 真实 Chromium）
// 覆盖 brief 的首页 QA 清单：8 品类 / 36 / 初始 12 / 手机 20 / 叠加 6 / 搜索 / 空态 / 排序 /
// 加载更多 / 详情弹层（上一张/下一张/Esc/焦点）/ 喜欢（刷新保持与取消）/ 下载计数 /
// 投稿（校验/成功/蜜罐）/ 深链 / 头部搜索 / 移动菜单 / 三视口无横向溢出 / 全流程无 console error。
//
// 期望值来自数据文件 + lib/fuguang/client/filter.ts 的公开筛选语义（本地复算），
// 不照抄组件内部常量；每次交互都等「卡片顺序 + 状态条 + URL」三者同时收敛后再断言。

import fs from 'node:fs'
import path from 'node:path'
import {
  Suite,
  assert,
  assertEqual,
  assertDeepEqual,
  REPO_ROOT,
  attachDiagnostics,
  meaningfulConsoleErrors,
  settle,
  sleep,
  shot,
} from './lib/harness.mjs'

/* -------------------------------------------------------------------------- */
/*                               数据 & 期望模型                               */
/* -------------------------------------------------------------------------- */

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'))
const SITE = readJson('data/fuguang/site.json')
const WORKS = readJson('data/fuguang/works.json')
const BY_SLUG = new Map(WORKS.map((w) => [w.slug, w]))
const CATS = SITE.categories
const COLORS = SITE.colors
const STYLES = SITE.styles
const DEVICES = SITE.devices
const COLLECTIONS = SITE.collections
const CAT_MAP = new Map(CATS.map((c) => [c.id, c]))
const COLOR_MAP = new Map(COLORS.map((c) => [c.id, c]))
const STYLE_MAP = new Map(STYLES.map((c) => [c.id, c]))
const DEVICE_MAP = new Map(DEVICES.map((c) => [c.id, c]))
// v0.3 起详情弹层默认选中该设备的最高清晰度档位（手机 2K，电脑 4K）。
const TOP_RES = {
  phone: { key: '2k', label: '2K', res: '1440×2560' },
  desktop: { key: '4k', label: '4K', res: '3840×2160' },
}
const topHref = (w) => `/v2/resolutions/${w.slug}-${TOP_RES[w.device].key}.webp`
const FEATURED_SLUGS = SITE.featured?.picks ?? []
const ALL_SLUGS = WORKS.map((w) => w.slug)

const VIEW = { width: 1440, height: 900 }
const VIEW_WIDE = { width: 1920, height: 1080 }
const VIEW_MOBILE = { width: 390, height: 844 }

const cleanQuery = (v) => {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim()
  const a = Array.from(t)
  return a.length > 60 ? a.slice(0, 60).join('').trimEnd() : t
}

// 与 lib/fuguang/client/filter.ts 的 HAYSTACK 同一语义（title/sub/desc/tags/author/…）。
const HAYSTACK = new Map(
  WORKS.map((w) => {
    const cat = CAT_MAP.get(w.category)
    const dev = DEVICE_MAP.get(w.device)
    const parts = [
      w.slug, w.title, w.sub, w.desc, w.author, w.role, w.date,
      ...(w.tags ?? []),
      cat?.name, cat?.en,
      dev?.name, dev?.en, dev?.line,
      w.ratio, w.res,
      w.legacy ? '旧藏 回归' : '',
      w.featured ? '精选 编辑推荐' : '',
      ...w.colors.flatMap((id) => [id, COLOR_MAP.get(id)?.name]),
      ...w.styles.flatMap((id) => [id, STYLE_MAP.get(id)?.name]),
      ...(w.device === 'phone' ? ['手机壁纸', '手机', '竖屏'] : ['电脑壁纸', '电脑', '桌面', '横屏']),
    ]
    return [w.slug, parts.filter(Boolean).join(' ').toLowerCase()]
  }),
)

const dateNum = (d) => Number(String(d).replace(/\./g, ''))
const cmpSlug = (a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)

function sortModel(list, sort = 'hot') {
  const arr = [...list]
  if (sort === 'new') {
    arr.sort((a, b) => dateNum(b.date) - dateNum(a.date) || b.likes - a.likes || cmpSlug(a, b))
  } else if (sort === 'old') {
    arr.sort((a, b) => dateNum(a.date) - dateNum(b.date) || b.likes - a.likes || cmpSlug(a, b))
  } else {
    arr.sort((a, b) => b.likes - a.likes || cmpSlug(a, b))
  }
  return arr
}

const DEFAULTS = { device: 'all', category: 'all', color: 'all', style: 'all', query: '', sort: 'hot' }

/** 本地筛选/排序模型：以种子 likes 为基准（测试结束前必须还原喜欢，否则会污染顺序）。 */
function model(input = {}) {
  const f = { ...DEFAULTS, ...input }
  const tokens = cleanQuery(f.query).toLowerCase().split(/\s+/).filter(Boolean)
  const list = WORKS.filter((w) => {
    if (f.device !== 'all' && w.device !== f.device) return false
    if (f.category !== 'all' && w.category !== f.category) return false
    if (f.color !== 'all' && !w.colors.includes(f.color)) return false
    if (f.style !== 'all' && !w.styles.includes(f.style)) return false
    if (tokens.length) {
      const hay = HAYSTACK.get(w.slug) ?? ''
      for (const t of tokens) if (!hay.includes(t)) return false
    }
    return true
  })
  return sortModel(list, f.sort)
}

/** URL 查询参数期望（默认值省略；顺序 category → device → color → style → q → sort）。 */
function queryModel(input = {}) {
  const f = { ...DEFAULTS, ...input }
  const o = {}
  if (f.category !== 'all') o.category = f.category
  if (f.device !== 'all') o.device = f.device
  if (f.color !== 'all') o.color = f.color
  if (f.style !== 'all') o.style = f.style
  if (f.query) o.q = cleanQuery(f.query)
  if (f.sort !== 'hot') o.sort = f.sort
  return o
}

const hasFilter = (input = {}) => {
  const f = { ...DEFAULTS, ...input }
  return f.device !== 'all' || f.category !== 'all' || f.color !== 'all' || f.style !== 'all' || !!cleanQuery(f.query)
}

// hasActiveFilter 只把 category/device/color/style/q 视为筛选；排序不算筛选。
// 仅切 sort 时状态条仍是「显示 12 / 36 张」，且不显示「清空筛选」。
const isActive = (input = {}) => {
  const f = { ...DEFAULTS, ...input }
  return hasFilter(f)
}

/** 当前 Library 的状态条公式：激活态「筛选出 N 张 · 已显示 M 张」；非激活「显示 M / N 张」。 */
const statusText = (input, shown) => {
  const n = model(input).length
  return isActive(input) ? `筛选出 ${n} 张 · 已显示 ${shown} 张` : `显示 ${shown} / ${n} 张`
}

/* v0.3 参数化：数量以 works.json 为准（36→48，手机 20→32，电脑 16→16），不再写死旧基线。 */
const N_ALL = WORKS.length
const N_PHONE = WORKS.filter((w) => w.device === 'phone').length
const N_DESKTOP = WORKS.filter((w) => w.device === 'desktop').length
const N_GUOFENG = WORKS.filter((w) => w.category === 'guofeng').length
const N_GUOFENG_PHONE = WORKS.filter((w) => w.category === 'guofeng' && w.device === 'phone').length
const N_STACK = WORKS.filter((w) => w.category === 'guofeng' && w.device === 'phone' && w.colors.includes('red')).length
const N_STACK_STYLE = WORKS.filter((w) => w.category === 'guofeng' && w.device === 'phone' && w.colors.includes('red') && w.styles.includes('guofeng')).length

const sameObj = (a, b) => {
  const ka = Object.keys(a || {})
  const kb = Object.keys(b || {})
  return ka.length === kb.length && ka.every((k) => a[k] === b[k])
}

/* -------------------------------------------------------------------------- */
/*                               浏览器状态管理                                 */
/* -------------------------------------------------------------------------- */

let BASE = ''
let browser = null
const liveContexts = new Set()
const diary = [] // { name, diag } — 全流程 console/pageerror 汇总

async function openPage(opts = {}) {
  const { url = '/explore', viewport = VIEW, name = 'explore', needGallery = true } = opts
  const context = await browser.newContext({ viewport, locale: 'zh-CN' })
  liveContexts.add(context)
  const page = await context.newPage()
  const diag = attachDiagnostics(page)
  diary.push({ name, diag })
  const resp = await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await sleep(200)
  if (needGallery) {
    await page.waitForSelector('#gallery', { timeout: 30000 })
    await settle(page, 5000)
    await sleep(300)
  }
  return { context, page, diag, status: resp ? resp.status() : 0 }
}

async function closeAllPages() {
  for (const c of [...liveContexts]) {
    try { await c.close() } catch { /* ignore */ }
    liveContexts.delete(c)
  }
}

async function reloadPage(page, url) {
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await sleep(200)
  await page.waitForSelector('#gallery', { timeout: 30000 })
  await settle(page, 5000)
  await sleep(300)
}

async function poll(fn, pred, timeout, label) {
  const start = Date.now()
  let last = null
  let lastErr = null
  while (Date.now() - start < timeout) {
    try {
      const v = await fn()
      last = v
      if (pred(v)) return v
    } catch (e) {
      lastErr = e
    }
    await sleep(150)
  }
  const detail = JSON.stringify(last)
  throw new Error(
    `等待超时（${timeout}ms）：${label}${lastErr ? `；lastErr=${lastErr.message}` : ''}；last=${detail ? detail.slice(0, 900) : 'null'}`,
  )
}

/* -------------------------------------------------------------------------- */
/*                                 页面读数                                    */
/* -------------------------------------------------------------------------- */

async function galleryState(page) {
  return page.evaluate(() => {
    const q = (s) => document.querySelector(s)
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim()
    const vis = (el) => {
      if (!el) return false
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !el.hidden
    }
    const pressed = (sel, attr) =>
      Array.from(document.querySelectorAll(sel))
        .filter((b) => b.getAttribute('aria-pressed') === 'true')
        .map((b) => (attr ? b.getAttribute(attr) || '' : norm(b.textContent)))
    const cards = Array.from(document.querySelectorAll('#gallery article.work-card[data-slug]'))
    const statusEl = q('#galleryStatus')
    return {
      cards: cards.map((c) => c.getAttribute('data-slug')),
      cardDevices: cards.map((c) => c.getAttribute('data-device')),
      cardTexts: cards.map((c) => norm(c.textContent).slice(0, 200)),
      status: norm(statusEl && statusEl.textContent),
      statusVisible: vis(statusEl),
      emptyVisible: vis(q('#galleryEmpty')),
      clearVisible: vis(q('#clearFilters')),
      loadMoreVisible: vis(q('#loadMore')),
      endVisible: vis(q('#galleryEnd')),
      endText: norm(q('#galleryEnd') && q('#galleryEnd').textContent),
      loadMoreText: norm(q('#loadMore') && q('#loadMore').textContent),
      activeCat: pressed('#categoryChips button.chip', 'data-value'),
      activeColor: pressed('#colorChips button.chip', 'data-value'),
      activeStyle: pressed('#styleChips button.chip', 'data-value'),
      activeDevice: pressed('#deviceTabs button.device-tab', 'data-device'),
      sort: q('#sortSelect') ? q('#sortSelect').value : null,
      search: q('#searchInput') ? q('#searchInput').value : null,
      url: location.pathname + location.search,
      params: Object.fromEntries(new URLSearchParams(location.search).entries()),
      scrollY: window.scrollY,
      htmlOverflow: getComputedStyle(document.documentElement).overflow,
      bodyOverflow: getComputedStyle(document.body).overflow,
      modalOpen: !!q('dialog[open]'),
    }
  })
}

function parseStatus(text) {
  const t = text || ''
  const shown = /显示\s*(\d+)\s*\/\s*(\d+)\s*张/.exec(t)
  const filt = /筛选出\s*(\d+)\s*张/.exec(t)
  const shownAlt = /已显示\s*(\d+)\s*张/.exec(t)
  return {
    shown: shownAlt ? Number(shownAlt[1]) : shown ? Number(shown[1]) : null,
    total: filt ? Number(filt[1]) : shown ? Number(shown[2]) : null,
    filteredTotal: filt ? Number(filt[1]) : null,
  }
}

/**
 * 等卡片顺序、状态条、aria-pressed、URL 同时收敛到 filter 的期望模型，然后逐项断言。
 * 返回收敛后的 galleryState。
 */
async function waitFilter(page, input = {}, opts = {}) {
  const f = { ...DEFAULTS, ...input }
  const exp = model(f)
  const expShown = exp.map((w) => w.slug).slice(0, 12)
  const expParams = queryModel(f)
  const filtered = isActive(f)
  const label = opts.label || JSON.stringify(input)

  let st
  try {
    st = await poll(
      () => galleryState(page),
      (s) => {
        if (s.cards.join('|') !== expShown.join('|')) return false
        const p = parseStatus(s.status)
        if (p.total !== exp.length || p.shown !== Math.min(12, exp.length)) return false
        if (!sameObj(s.params, expParams)) return false
        // 激活态
        const catOn = s.activeCat.filter((v) => v !== 'all')
        if (catOn.join(',') !== (f.category === 'all' ? '' : f.category)) return false
        const colOn = s.activeColor.filter((v) => v !== 'all')
        if (colOn.join(',') !== (f.color === 'all' ? '' : f.color)) return false
        const styOn = s.activeStyle.filter((v) => v !== 'all')
        if (styOn.join(',') !== (f.style === 'all' ? '' : f.style)) return false
        if (s.activeDevice.join(',') !== f.device) return false
        if (s.sort !== f.sort) return false
        return true
      },
      opts.timeout ?? 10000,
      `筛选态 ${label}（期望 ${exp.length} 张，前 12：${expShown.slice(0, 4).join(',')}…）`,
    )
  } catch (e) {
    const s = await galleryState(page).catch(() => null)
    if (s) {
      console.log(`        [debug ${label}] cards=${s.cards.length} status="${s.status}" url=${s.url} sort=${s.sort} dev=${s.activeDevice} cat=${s.activeCat} col=${s.activeColor} sty=${s.activeStyle} search=${JSON.stringify(s.search)}`)
    }
    throw e
  }

  // 明确断言语义（比收敛条件更友好的失败信息）
  const p = parseStatus(st.status)
  assertEqual(p.total, exp.length, `${label}: 状态条总数 (${st.status})`)
  assertEqual(p.shown, Math.min(12, exp.length), `${label}: 状态条已显示数 (${st.status})`)
  if (filtered) {
    assertEqual(p.filteredTotal, exp.length, `${label}: 状态条「筛选出 N 张」(${st.status})`)
    assert(st.status.includes(`筛选出 ${exp.length} 张`), `${label}: 状态条缺少「筛选出 ${exp.length} 张」：${st.status}`)
  } else {
        assert(!st.status.includes('筛选出'), `${label}: 无筛选时不应出现「筛选出」：${st.status}`)
        assert(st.status.includes(`显示 ${Math.min(12, exp.length)} / ${exp.length} 张`), `${label}: 状态条应为「显示 ${Math.min(12, exp.length)} / ${exp.length} 张」：${st.status}`)
  }
  assertEqual((st.cardDevices || []).every((d) => d === (f.device === 'all' ? d : f.device)), true, `${label}: 卡片 data-device 应与筛选一致`)
  return st
}

/** 点一个筛选控件并等待收敛；若首次点击疑似落在 hydration 之前，幂等重试一次。 */
async function clickExpect(page, selector, input, opts = {}) {
  const loc = page.locator(selector).first()
  await loc.scrollIntoViewIfNeeded().catch(() => {})
  await loc.click()
  try {
    return await waitFilter(page, input, { label: opts.label || selector, timeout: opts.timeout ?? 7000 })
  } catch (e) {
    console.log(`        [retry click] ${selector}：${String(e.message).slice(0, 160)}`)
    await loc.click().catch(() => {})
    return await waitFilter(page, input, { label: opts.label || selector, timeout: 7000 })
  }
}

/**
 * 点击后会由页面把视口滚回 #gallery 的入口（专题/品类卡/热门词/设备 CTA/页脚快捷）专用：
 * 先让 Playwright 自身的自动滚动落定，再点击。
 *
 * 原因：html { scroll-behavior: smooth } 下，locator.click() 之前的 scrollIntoViewIfNeeded 是动画的。
 * 如果点击恰好落在动画尚未结束时，Chrome 会丢掉点击回调里随后发起的
 * gallery.scrollIntoView({ behavior: 'smooth' }) —— 实测（.probe-ex11.mjs）4 轮里 1 轮：
 * Playwright 自动滚到页脚后立即点击，之后 7s 没有任何 scroll 事件。真实用户在静止页面点击不受影响；
 * 这是测试驱动的时序竞争，不是产品缺陷。这里只等“自动滚动停稳”，不放宽任何断言。
 */
async function clickAfterScrollSettles(page, locator) {
  await locator.scrollIntoViewIfNeeded().catch(() => {})
  let last = null
  let stable = 0
  for (let i = 0; i < 50 && stable < 3; i++) {
    const y = await page.evaluate(() => Math.round(window.scrollY))
    if (y === last) stable += 1
    else {
      last = y
      stable = 0
    }
    if (stable < 3) await sleep(80)
  }
  await locator.click()
}

async function expectCardsLength(page, n, label) {
  return poll(
    () => galleryState(page),
    (s) => s.cards.length === n,
    label === 'more' ? 8000 : 5000,
    `${label} → ${n} 张卡片`,
  )
}

/** v0.3：每次「加载更多」只追加 12 张；数量 >24 时（手机 32 / 全量 48）需循环点到 n。 */
async function loadMoreUntil(page, n, label) {
  let st = await galleryState(page)
  let guard = 0
  while (st.cards.length < n && guard++ < 12) {
    const before = st.cards.length
    await page.locator('#loadMore').click()
    st = await expectCardsLength(page, Math.min(n, before + 12), label)
  }
  return st
}

/* -------------------------------------------------------------------------- */
/*                  详情 / 投稿 / 焦点 / 计数 读数（EX-10 起）                 */
/* -------------------------------------------------------------------------- */

let DATA_DIR = ''
const readStateFile = (name) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'))
  } catch {
    return null
  }
}
const fmt = (n) => new Intl.NumberFormat('en-US').format(n)
const parseIndexText = (t) => {
  const m = /(\d+)\s*\/\s*(\d+)/.exec(t || '')
  return m ? { n: Number(m[1]), total: Number(m[2]) } : null
}
const seqPos = (seq, slug) => {
  const i = seq.findIndex((w) => w.slug === slug)
  return i < 0 ? null : { n: i + 1, total: seq.length }
}

async function apiMe(page) {
  return page.evaluate(async () => {
    const r = await fetch('/api/me')
    return r.json()
  })
}

async function apiWork(page, slug) {
  return page.evaluate(async (slug) => {
    const r = await fetch(`/api/works/${encodeURIComponent(slug)}`)
    return { status: r.status, body: await r.json() }
  }, slug)
}

async function dialogState(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim()
    const txt = (sel, root = document) => norm(root.querySelector(sel)?.textContent)
    const vis = (el) => {
      if (!el) return false
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !el.hidden
    }
    const wd = document.querySelector('#workDialog')
    const sd = document.querySelector('#submitDialog')
    const wOpen = !!wd && wd.open
    const sOpen = !!sd && sd.open
    const out = {
      open: wOpen,
      dialogOpen: !!document.querySelector('dialog[open]'),
      submitOpen: sOpen,
      htmlClass: document.documentElement.className,
      htmlOverflow: getComputedStyle(document.documentElement).overflow,
      scrollY: Math.round(window.scrollY),
    }
    if (wOpen) {
      const img = wd.querySelector('#wdImage')
      const like = wd.querySelector('#wdLike')
      const dl = wd.querySelector('#wdDownload')
      Object.assign(out, {
        slug: wd.getAttribute('data-work-slug') || '',
        title: txt('#wdTitle', wd),
        sub: txt('#wdSub', wd),
        kicker: txt('#wdKicker', wd),
        author: txt('#wdAuthor', wd),
        role: txt('#wdRole', wd),
        date: txt('#wdDate', wd),
        desc: txt('#wdDesc', wd),
        tags: Array.from(wd.querySelectorAll('#wdTags > span')).map((e) => norm(e.textContent)),
        device: txt('#wdDevice', wd),
        aspect: txt('#wdAspect', wd),
        res: txt('#wdRes', wd),
        cat: txt('#wdCat', wd),
        colors: txt('#wdColors', wd),
        styles: txt('#wdStyles', wd),
        index: txt('#wdIndex', wd),
        likePressed: like ? like.getAttribute('aria-pressed') : null,
        likeCount: txt('#wdLikeCount', wd),
        likeLabel: like ? like.getAttribute('aria-label') || '' : '',
        downloadLabel: dl ? dl.getAttribute('aria-label') || '' : '',
        downloadHref: dl ? dl.getAttribute('href') || '' : '',
        downloadAttr: dl ? dl.getAttribute('download') || '' : '',
        downloadText: txt('#wdDownload', wd),
        downloadMeta: txt('#wdDownloadMeta', wd),
        imgAlt: img ? img.getAttribute('alt') : null,
        imgSrc: img ? img.getAttribute('src') : null,
        imgComplete: !!img && img.complete && img.naturalWidth > 0,
        ariaModal: wd.getAttribute('aria-modal'),
        labelledby: wd.getAttribute('aria-labelledby'),
      })
    }
    if (sOpen) {
      const f = (sel) => sd.querySelector(sel)
      out.submit = {
        focused: document.activeElement && document.activeElement.id ? document.activeElement.id : '',
        name: f('#submitName')?.value ?? '',
        email: f('#submitEmail')?.value ?? '',
        link: f('#submitLink')?.value ?? '',
        note: f('#submitNote')?.value ?? '',
        website: f('#submitWebsite')?.value ?? '',
        error: txt('#submitError', sd),
        errorVisible: vis(f('#submitError')),
        errorRole: f('#submitError') ? f('#submitError').getAttribute('role') : null,
        successVisible: vis(f('#submitSuccess')),
        successText: txt('#submitSuccess', sd),
        successRole: f('#submitSuccess') ? f('#submitSuccess').getAttribute('role') : null,
        introVisible: vis(f('#submitIntro')),
        nameInvalid: f('#submitName')?.getAttribute('aria-invalid') || null,
        emailInvalid: f('#submitEmail')?.getAttribute('aria-invalid') || null,
        linkInvalid: f('#submitLink')?.getAttribute('aria-invalid') || null,
        fieldErrors: Array.from(sd.querySelectorAll('.form-field-error'))
          .map((e) => norm(e.textContent))
          .filter(Boolean),
      }
    }
    return out
  })
}

async function focusState(page) {
  return page.evaluate(() => {
    const el = document.activeElement
    const wd = document.querySelector('#workDialog')
    const sd = document.querySelector('#submitDialog')
    return {
      tag: el ? el.tagName : null,
      id: el && el.id ? el.id : '',
      inDialog: !!(el && el.closest && el.closest('dialog[open]')),
      inWorkDialog: !!(el && wd && wd.contains(el)),
      inSubmitDialog: !!(el && sd && sd.contains(el)),
      openWork: el && el.getAttribute ? el.getAttribute('data-open-work') : null,
      inCard: !!(el && el.closest && el.closest('#gallery article.work-card[data-slug]')),
      text: el ? (el.getAttribute('aria-label') || (el.textContent || '').trim()).slice(0, 50) : '',
    }
  })
}

async function likeUiState(page, slug) {
  return page.evaluate((slug) => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim()
    const btn = document.querySelector(`#gallery button.like-btn[data-like="${slug}"]`)
    const wd = document.querySelector('#workDialog')
    const wLike = wd && wd.open ? wd.querySelector('#wdLike') : null
    return {
      pressed: btn ? btn.getAttribute('aria-pressed') : null,
      count: btn ? norm(btn.querySelector('.like-count')?.textContent) : null,
      label: btn ? btn.getAttribute('aria-label') : null,
      disabled: btn ? btn.disabled : null,
      wdPressed: wLike ? wLike.getAttribute('aria-pressed') : null,
      wdCount: wLike ? norm(wLike.textContent) : null,
    }
  }, slug)
}

/** 断言详情弹层所有字段都与种子数据/契约一致。 */
function assertDialogWork(d, w, seq, label, opts = {}) {
  const cat = CAT_MAP.get(w.category)
  const dev = DEVICE_MAP.get(w.device)
  const top = TOP_RES[w.device]
  const liked = !!opts.liked
  const count = opts.count ?? w.likes
  assertEqual(d.slug, w.slug, `${label}: data-work-slug`)
  assertEqual(d.title, w.title, `${label}: 标题`)
  assertEqual(d.sub, w.sub, `${label}: 副题`)
  assertEqual(d.kicker, `${cat.name} · ${cat.en}`, `${label}: 题材 kicker`)
  assertEqual(d.author, w.author, `${label}: 作者`)
  assertEqual(d.role, w.role || (w.legacy ? 'V1.12 馆藏' : '造梦者'), `${label}: 角色`)
  assertEqual(d.date, w.date, `${label}: 日期`)
  assertEqual(d.desc, w.desc, `${label}: 描述`)
  assertDeepEqual(d.tags, (w.tags || []).map((t) => `#${t}`), `${label}: 标签`)
  assertEqual(d.device, dev.name, `${label}: 设备`)
  assertEqual(d.aspect, `${w.ratio} ${w.device === 'phone' ? '竖幅' : '横幅'}`, `${label}: 画幅`)
  assertEqual(d.res, `${top.label} · ${top.res}`, `${label}: 分辨率（默认最高档）`)
  assertEqual(d.cat, cat.name, `${label}: 题材`)
  assertEqual(d.colors, w.colors.map((id) => COLOR_MAP.get(id)?.name ?? id).join(' / '), `${label}: 色系`)
  assertEqual(d.styles, w.styles.map((id) => STYLE_MAP.get(id)?.name ?? id).join(' / '), `${label}: 风格`)
  assertEqual(d.imgAlt, w.alt, `${label}: 图片 alt`)
  assert(d.imgSrc && d.imgSrc.endsWith(w.image), `${label}: 图片 src 应为 ${w.image}，实际 ${d.imgSrc}`)
  assertEqual(d.imgComplete, true, `${label}: 图片应加载完成`)
  assertDeepEqual(parseIndexText(d.index), seqPos(seq, w.slug), `${label}: 序号（${d.index}）`)
  assertEqual(d.likePressed, String(liked), `${label}: 弹层喜欢 aria-pressed`)
  assertEqual(d.likeCount, fmt(count), `${label}: 弹层喜欢数`)
  assertEqual(d.likeLabel, `${liked ? '取消喜欢' : '喜欢'}《${w.title}》`, `${label}: 弹层喜欢 aria-label`)
  assertEqual(d.downloadLabel, `下载《${w.title}》 ${top.label}（${top.res}）`, `${label}: 下载 aria-label`)
  assertEqual(d.downloadHref, topHref(w), `${label}: 下载 href 应为最高档`)
  assertEqual(
    d.downloadAttr,
    `${w.slug}-${w.ratio.replace(':', 'x')}-${top.key}.webp`,
    `${label}: 下载 download 属性`,
  )
  assertEqual(d.downloadMeta, `WEBP · ${top.label} · ${top.res}`, `${label}: 下载 meta`)
  assert(d.downloadText.includes('下载此壁纸'), `${label}: 下载按钮文案：${d.downloadText}`)
  assertEqual(d.labelledby, 'wdTitle', `${label}: aria-labelledby`)
  assertEqual(d.ariaModal, 'true', `${label}: aria-modal`)
}

/* -------------------------------------------------------------------------- */
/*                                   套件入口                                  */
/* -------------------------------------------------------------------------- */

export async function runExploreSuite(ctx) {
  const s = new Suite(
    'explore',
    `首页 /explore：8 品类 / ${N_ALL} 作品 / 初始 12 / 手机 ${N_PHONE} / 叠加 ${N_STACK} / 搜索 / 空态 / 排序 / 加载更多 / 详情 / 喜欢 / 下载 / 投稿 / 深链 / 移动菜单 / 无 console 错误`,
  )
  BASE = ctx.base
  DATA_DIR = ctx.dataDir || ''
  browser = ctx.browser

  const ev = (r) => (Array.isArray(r) ? { evidence: r } : r)

  try {
    /* ---------------------------------------------------------------------- */
    /* EX-01 SSR                                                              */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-01', 'SSR：GET /explore 200；HTML 直接含 h1、6 个分区、8 品类卡、初始 12 卡、弹层；禁用 JS 后仍可见', async () => {
      const res = await fetch(BASE + '/explore')
      const html = await res.text()
      assertEqual(res.status, 200, 'GET /explore 状态码')
      assert(/text\/html/.test(res.headers.get('content-type') || ''), 'content-type 应为 text/html')
      assert(/<html[^>]+lang="zh-CN"/.test(html), 'html lang 应为 zh-CN')
      for (const id of ['featured', 'categories', 'gallery', 'ranking', 'collections', 'about']) {
        assert(html.includes(`id="${id}"`), `SSR HTML 缺少分区 #${id}`)
      }
      for (const id of ['heroTitle', 'heroSearch', 'galleryStatus', 'workDialog', 'submitDialog', 'categoryChips', 'sortSelect']) {
        assert(html.includes(`id="${id}"`), `SSR HTML 缺少 #${id}`)
      }
      assertEqual((html.match(/<h1[\s>]/g) || []).length, 1, 'SSR 应恰好有 1 个 h1')
      for (const c of CATS) assert(html.includes(c.name), `SSR HTML 应包含分类名「${c.name}」`)
      for (const w of ['tianque-xuanyu', 'zhusha-zhuang', 'xuanmao-wangyue']) {
        assert(html.includes(w), `SSR HTML 应包含精选作品 ${w}`)
      }
      assertEqual((html.match(/data-category-card=/g) || []).length, 8, 'SSR 品类卡数量')
      const ssrSlugs = [...html.matchAll(/data-slug="([a-z0-9-]+)"/g)].map((m) => m[1]).filter((x) => BY_SLUG.has(x))
      const first12 = model({}).slice(0, 12).map((w) => w.slug)
      assertDeepEqual([...new Set(ssrSlugs)], first12, 'SSR 首屏 12 卡应为全库人气前 12（无重复）')
      assertEqual(ssrSlugs.length, 12, 'SSR data-slug 出现次数应为 12')
      assert(!/data-src=|loading="lazy"[^>]*src="data:/.test(html), '首屏卡片不应依赖 JS 才出内容')

      // 禁用 JS：首屏必须仍然是完整可读的（不是空壳）
      const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: VIEW })
      liveContexts.add(noJs)
      const p = await noJs.newPage()
      await p.goto(BASE + '/explore', { waitUntil: 'domcontentloaded', timeout: 30000 })
      const noJsInfo = await p.evaluate(() => ({
        h1: (document.querySelector('h1')?.innerText || '').replace(/\s+/g, ' ').trim(),
        cards: document.querySelectorAll('#gallery article.work-card').length,
        cats: document.querySelectorAll('[data-category-card]').length,
        status: (document.querySelector('#galleryStatus')?.textContent || '').replace(/\s+/g, ' ').trim(),
        featured: document.querySelectorAll('#featured [data-open-work]').length,
        rank: document.querySelectorAll('#ranking [data-open-work]').length,
        bodyText: document.body.innerText.length,
      }))
      assert(noJsInfo.h1.includes('每一屏') && noJsInfo.h1.includes('一眼惊艳'), `无 JS 时 h1 应可读：${noJsInfo.h1}`)
      assertEqual(noJsInfo.cards, 12, '无 JS 时首屏卡片数')
      assertEqual(noJsInfo.cats, 8, '无 JS 时品类卡数')
      assert(noJsInfo.status.includes('12') && noJsInfo.status.includes(String(N_ALL)), `无 JS 时状态条应可读：${noJsInfo.status}`)
      assert(noJsInfo.featured >= 3, `无 JS 时精选入口数应 ≥3：${noJsInfo.featured}`)
      assert(noJsInfo.rank >= 6, `无 JS 时榜单行数应 ≥6：${noJsInfo.rank}`)
      assert(noJsInfo.bodyText > 500, '无 JS 时页面正文应非空')
      await noJs.close()
      liveContexts.delete(noJs)
      return { details: { ssrSlugs, noJsInfo } }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-02 首屏结构 / 8 品类 / 控件清单                                       */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-02', '首屏结构：1 个 h1、6 分区、8 品类卡/8 分类条、7 色系、6 风格、3 排序、设备 3 标签含 36/20/16、3 精选、3 专题、导航锚点', async () => {
      const { page } = await openPage({ name: 'ex02-structure' })
      try {
        const d = await page.evaluate(() => {
          const norm = (x) => (x || '').replace(/\s+/g, ' ').trim()
          const all = (sel) => Array.from(document.querySelectorAll(sel))
          const txt = (el) => norm(el && (el.innerText || el.textContent))
          return {
            h1s: all('h1').map(txt),
            sections: ['featured', 'categories', 'gallery', 'ranking', 'collections', 'about'].filter((id) => document.getElementById(id)),
            catCards: all('button.cat-card[data-category-card]').map((b) => ({ id: b.getAttribute('data-category-card'), text: txt(b), aria: b.getAttribute('aria-label') || '' })),
            catChips: all('#categoryChips button.chip[data-value]').map((b) => b.getAttribute('data-value')),
            colorChips: all('#colorChips button.chip[data-value]').map((b) => b.getAttribute('data-value')),
            styleChips: all('#styleChips button.chip[data-value]').map((b) => b.getAttribute('data-value')),
            catChipText: all('#categoryChips button.chip[data-value]').map(txt),
            colorChipText: all('#colorChips button.chip[data-value]').map(txt),
            styleChipText: all('#styleChips button.chip[data-value]').map(txt),
            sortOpts: all('#sortSelect option').map((o) => ({ value: o.value, text: txt(o) })),
            deviceTabs: all('#deviceTabs button.device-tab[data-device]').map((b) => ({ device: b.getAttribute('data-device'), text: txt(b), aria: b.getAttribute('aria-label') || '', pressed: b.getAttribute('aria-pressed') })),
            featured: all('#featured [data-open-work]').map((a) => a.getAttribute('data-open-work')),
            collections: all('#collections .collection-btn[data-collection]').map((b) => b.getAttribute('data-collection')),
            collectionText: all('#collections .collection-btn[data-collection]').map(txt),
            collectionCardText: all('#collections .collection-card').map(txt),
            rankRows: all('#ranking .rank-row[data-open-work]').map((a) => a.getAttribute('data-open-work')),
            rankTabs: all('#rankTabs [data-rank-device]').map((b) => ({ v: b.getAttribute('data-rank-device'), text: txt(b), pressed: b.getAttribute('aria-pressed') })),
            navHrefs: all('.site-nav a').map((a) => a.getAttribute('href')),
            footerDevice: all('a[data-quick-device]').length,
            footerCat: all('a[data-quick-category]').length,
            ticker: !!document.querySelector('.ticker'),
            statWorks: all('[data-stat]').map((el) => norm(el.textContent)),
            heroQuickQueries: all('.hero-keywords [data-quick-query]').map((b) => b.getAttribute('data-quick-query')),
            heroDeviceCta: all('.device-cta[data-quick-device]').map((b) => b.getAttribute('data-quick-device')),
            h1FontSize: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize),
          }
        })
        assertEqual(d.h1s.length, 1, '页面应恰好 1 个 h1')
        assert(d.h1s[0].includes('每一屏') && d.h1s[0].includes('一眼惊艳'), `h1 文案异常：${d.h1s[0]}`)
        assertDeepEqual(d.sections, ['featured', 'categories', 'gallery', 'ranking', 'collections', 'about'], '六个分区应齐全')
        // 8 品类卡
        assertEqual(d.catCards.length, 8, '品类卡应为 8 张')
        assertDeepEqual(d.catCards.map((c) => c.id), CATS.map((c) => c.id), '8 品类卡 id 顺序/集合应与 site.json 一致')
        for (const c of d.catCards) {
          const meta = CAT_MAP.get(c.id)
          assert(c.text.includes(meta.name), `品类卡 ${c.id} 文本应含「${meta.name}」：${c.text.slice(0, 80)}`)
          const cnt = model({ category: c.id }).length
          assert(c.aria.includes(meta.name) && c.aria.includes(String(cnt)), `品类卡 ${c.id} aria-label 应含分类名与数量 ${cnt}：${c.aria}`)
        }
        // chips
        assertDeepEqual([...new Set(d.catChips.filter((v) => v !== 'all'))].sort(), CATS.map((c) => c.id).sort(), '分类 chip 集合应等于 8 品类')
        assert(d.catChips.includes('all'), '分类 chips 应含「全部」')
        assertDeepEqual([...new Set(d.colorChips.filter((v) => v !== 'all'))].sort(), COLORS.map((c) => c.id).sort(), '色系 chip 集合应等于 7 色系')
        assertDeepEqual([...new Set(d.styleChips.filter((v) => v !== 'all'))].sort(), STYLES.map((c) => c.id).sort(), '风格 chip 集合应等于 6 风格')
        for (const c of COLORS) assert(d.colorChipText.some((t) => t.includes(c.name)), `色系 chips 应显示「${c.name}」`)
        for (const c of STYLES) assert(d.styleChipText.some((t) => t.includes(c.name)), `风格 chips 应显示「${c.name}」`)
        // 排序
        assertDeepEqual(d.sortOpts.map((o) => o.value).sort(), ['hot', 'new', 'old'], '排序下拉应有 hot/new/old 三项')
        // 设备 tabs
        assertDeepEqual(d.deviceTabs.map((t) => t.device), ['all', 'phone', 'desktop'], '设备 tabs 应为 all/phone/desktop')
        const tabAll = d.deviceTabs.find((t) => t.device === 'all')
        const tabPhone = d.deviceTabs.find((t) => t.device === 'phone')
        const tabDesk = d.deviceTabs.find((t) => t.device === 'desktop')
        assert(tabAll.text.includes(String(N_ALL)), `全部 tab 应显示 ${N_ALL}：${tabAll.text}`)
        assert(tabPhone.text.includes(String(N_PHONE)), `手机 tab 应显示 ${N_PHONE}：${tabPhone.text}`)
        assert(tabDesk.text.includes(String(N_DESKTOP)), `电脑 tab 应显示 ${N_DESKTOP}：${tabDesk.text}`)
        assertEqual(tabAll.pressed, 'true', '默认应选中「全部」设备 tab')
        assert(tabPhone.text.includes('手机'), `手机 tab 文案应含手机：${tabPhone.text}`)
        assert(tabDesk.text.includes('电脑'), `电脑 tab 文案应含电脑：${tabDesk.text}`)
        // 精选 / 专题 / 榜单 / 导航
        assertEqual(d.featured.length, 3, '精选入口应为 3 个')
        assertDeepEqual([...new Set(d.featured)].sort(), [...FEATURED_SLUGS].sort(), '精选入口应指向 featured picks')
        assertEqual(d.collections.length, 3, '专题入口应为 3 个')
        assertDeepEqual([...new Set(d.collections)].sort(), COLLECTIONS.map((c) => c.id).sort(), '专题 id 集合')
        for (const c of COLLECTIONS) {
          const idx = d.collections.indexOf(c.id)
          const txt = d.collectionText[idx] || ''
          const cardTxt = d.collectionCardText[idx] || ''
          const cnt = model({ ...(c.filter || {}) }).length
          assert(cardTxt.includes(c.title), `专题卡 ${c.id} 应显示标题「${c.title}」：${cardTxt.slice(0, 100)}`)
          assert(txt.includes(String(cnt)), `专题「${c.title}」应显示数量 ${cnt}：${txt.slice(0, 100)}`)
        }
        assertEqual(d.rankRows.length, 6, '人气榜默认应 6 行')
        assertDeepEqual(d.rankRows, model({}).slice(0, 6).map((w) => w.slug), '人气榜 6 行应为全库 hot 前 6')
        assertDeepEqual(d.rankTabs.map((t) => t.v).sort(), ['all', 'desktop', 'phone'], '榜单 tabs 应为全部/手机/电脑')
        for (const href of ['#featured', '#categories', '#gallery', '#ranking', '#collections']) {
          assert(d.navHrefs.includes(href), `导航缺少锚点 ${href}（实际 ${d.navHrefs.join(',')}）`)
        }
        assert(d.footerDevice >= 2, '页脚应有设备快捷入口')
        assert(d.footerCat >= 6, `页脚应有热门分类快捷入口（≥6 个，实际 ${d.footerCat}）`)
        assert(d.ticker, '应有 ticker 跑马灯条')
        assert(d.heroQuickQueries.length >= 3, 'hero 应有 ≥3 个热门搜索词')
        assertDeepEqual(d.heroDeviceCta.sort(), ['desktop', 'phone'], 'hero 应有手机/电脑两个设备 CTA')
        const statsText = d.statWorks.join(' ')
        assert(statsText.includes(String(N_ALL)) && /8/.test(statsText), `hero 统计应体现 ${N_ALL} 作品 / 8 品类：${statsText}`)
        await shot(page, 'explore-01-desktop-first-screen')
        return { details: { catCards: d.catCards.map((c) => c.id), sortOpts: d.sortOpts, deviceTabs: d.deviceTabs.map((t) => t.text), rankRows: d.rankRows } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-03 初始 12 / 36                                                       */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-03', '初始画廊：命中 36 张、只渲染 12 张（hot 前 12）、状态条「显示 12 / 36 张」、加载更多可见、结束态隐藏、卡片信息完整', async () => {
      const { page } = await openPage({ name: 'ex03-initial' })
      try {
        const st = await waitFilter(page, {}, { label: '初始' })
        assertEqual(st.cards.length, 12, '首屏卡片数')
        assertEqual(new Set(st.cards).size, 12, '首屏卡片 slug 不应重复')
        assertEqual(st.loadMoreVisible, true, '首屏应显示「加载更多壁纸」')
        assert(st.loadMoreText.includes('加载更多'), `加载更多按钮文案应含「加载更多」：${st.loadMoreText}`)
        assertEqual(st.endVisible, false, '未加载完时不应显示 #galleryEnd')
        assertEqual(st.emptyVisible, false, '正常有结果时不应显示空态')
        assertEqual(st.statusVisible, true, '状态条应可见')
        assertEqual(st.status, `显示 12 / ${N_ALL} 张`, '初始状态条文案')
        assertEqual(st.sort, 'hot', '默认排序应为 hot')
        assertEqual(st.activeDevice.join(','), 'all', '默认设备筛选应为 all')
        assertEqual(st.search, '', '默认搜索框应为空')
        // 卡片内容完整性：标题、作者、喜欢数、图片 alt
        const cards = await page.evaluate(() => {
          const norm = (x) => (x || '').replace(/\s+/g, ' ').trim()
          return Array.from(document.querySelectorAll('#gallery article.work-card')).map((c) => {
            const img = c.querySelector('img')
            return {
              slug: c.getAttribute('data-slug'),
              device: c.getAttribute('data-device'),
              text: norm(c.innerText || c.textContent),
              imgAlt: img ? img.getAttribute('alt') : null,
              imgSrc: img ? img.getAttribute('src') : null,
              likeBtn: !!c.querySelector('button.like-btn[data-like]'),
              likePressed: c.querySelector('button.like-btn[data-like]')?.getAttribute('aria-pressed') ?? null,
              openHref: c.querySelector('a.work-open[data-open-work]')?.getAttribute('href') ?? null,
              openData: c.querySelector('a.work-open[data-open-work]')?.getAttribute('data-open-work') ?? null,
            }
          })
        })
        assertEqual(cards.length, 12, 'DOM 卡片数')
        for (let i = 0; i < cards.length; i++) {
          const w = BY_SLUG.get(st.cards[i])
          const c = cards[i]
          assert(c, `缺少卡片 ${st.cards[i]}`)
          assert(c.text.includes(w.title), `卡片 ${w.slug} 应显示标题「${w.title}」`)
          assert(c.text.includes(w.author), `卡片 ${w.slug} 应显示作者「${w.author}」`)
          assert(c.text.replace(/,/g, '').includes(String(w.likes)), `卡片 ${w.slug} 应显示喜欢数 ${w.likes}`)
          assertEqual(c.imgAlt, w.alt, `卡片 ${w.slug} 图片 alt 应等于 work.alt`)
          assert(c.imgSrc && c.imgSrc.includes(w.thumb), `卡片 ${w.slug} 图片 src 应指向缩略图 ${w.thumb}（实际 ${c.imgSrc}）`)
          assertEqual(c.device, w.device, `卡片 ${w.slug} data-device`)
          assertEqual(c.openHref, `/wallpaper/${w.slug}`, `卡片 ${w.slug} 详情链接 href`)
          assertEqual(c.openData, w.slug, `卡片 ${w.slug} data-open-work`)
          assert(c.likeBtn, `卡片 ${w.slug} 应有喜欢按钮 button.like-btn`)
          assertEqual(c.likePressed, 'false', `卡片 ${w.slug} 默认未喜欢 aria-pressed=false`)
        }
        await shot(page, 'explore-02-initial-12-cards')
        return { details: { count: st.cards.length, status: st.status } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-04 手机 20 / 电脑 16                                                 */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-04', '设备筛选：手机 · 9:16 → 20 张（仅 phone 卡、状态条 20、加载更多提示 8）；电脑 · 16:9 → 16 张；回全部 → 36', async () => {
      const { page } = await openPage({ name: 'ex04-device' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        let st = await clickExpect(page, '#deviceTabs button.device-tab[data-device="phone"]', { device: 'phone' }, { label: '手机 tab' })
        assertEqual(st.cards.length, 12, '手机筛选首屏仍应 12 张')
        assert(st.cardDevices.every((d) => d === 'phone'), '手机筛选下所有卡 data-device=phone')
        assertEqual(st.loadMoreVisible, true, '手机筛选 20 张时「加载更多」应可见')
        assert(st.loadMoreText.includes(String(N_PHONE - 12)) || st.loadMoreText.includes(`12 / ${N_PHONE}`), `加载更多提示应体现剩余 ${N_PHONE - 12} 张：${st.loadMoreText}`)
        // 加载完手机 20 张
        st = await loadMoreUntil(page, N_PHONE, 'phone-more')
        assertEqual(new Set(st.cards).size, N_PHONE, '手机加载完后应无重复')
        assert(st.cards.every((slug) => BY_SLUG.get(slug).device === 'phone'), '手机筛选加载更多后仍仅 phone 作品')
        assertDeepEqual(st.cards, model({ device: 'phone' }).map((w) => w.slug), '手机 20 张顺序应等于 hot 排序模型')
        assertEqual(st.status, statusText({ device: 'phone' }, N_PHONE), '手机全部加载后状态条')
        assertEqual(st.loadMoreVisible, false, '手机 20 张加载完后应隐藏加载更多')
        assertEqual(st.endVisible, true, '手机 20 张加载完后应显示结束态')
        await shot(page, 'explore-03-phone-20-all')

        // 切电脑：应从 12 张重新开始
        st = await clickExpect(page, '#deviceTabs button.device-tab[data-device="desktop"]', { device: 'desktop' }, { label: '电脑 tab' })
        assertEqual(st.cards.length, 12, '电脑筛选首屏 12 张')
        assert(st.cardDevices.every((d) => d === 'desktop'), '电脑筛选下所有卡 data-device=desktop')
        st = await loadMoreUntil(page, N_DESKTOP, 'desktop-more')
        assertDeepEqual(st.cards, model({ device: 'desktop' }).map((w) => w.slug), '电脑 16 张顺序应等于 hot 模型')
        assert(st.cards.every((slug) => BY_SLUG.get(slug).device === 'desktop'), '电脑筛选下全部为 desktop')
        assertEqual(st.status, statusText({ device: 'desktop' }, N_DESKTOP), '电脑全部加载后状态条')
        assertEqual(st.endVisible, true, '电脑 16 张加载完应显示结束态')
        await shot(page, 'explore-04-desktop-16-all')

        // 回全部：36、12 张
        st = await clickExpect(page, '#deviceTabs button.device-tab[data-device="all"]', {}, { label: '全部 tab' })
        assertEqual(st.cards.length, 12, '切回全部后应回到 12 张')
        assertEqual(parseStatus(st.status).total, N_ALL, '切回全部总数')
        assertEqual(st.loadMoreVisible, true, '切回全部后应重新显示加载更多')
        assertEqual(st.endVisible, false, '切回全部后结束态应隐藏')
        return { details: { phone: N_PHONE, desktop: N_DESKTOP, all: N_ALL } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-05 叠加筛选（数量随馆藏动态）                                         */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-05', `叠加筛选：手机 + 国风 + 红 = ${N_STACK}；再加风格「国风插画」= ${N_STACK_STYLE}；aria-pressed/URL 同步；清空筛选回 12/${N_ALL}`, async () => {
      const { page } = await openPage({ name: 'ex05-combo' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        let st = await clickExpect(page, '#categoryChips button.chip[data-value="guofeng"]', { category: 'guofeng' }, { label: '分类 → 国风' })
        assertEqual(parseStatus(st.status).total, N_GUOFENG, '国风分类数量')
        st = await clickExpect(page, '#deviceTabs button.device-tab[data-device="phone"]', { category: 'guofeng', device: 'phone' }, { label: '国风 + 手机' })
        assertEqual(parseStatus(st.status).total, N_GUOFENG_PHONE, '国风 + 手机数量')
        st = await clickExpect(page, '#colorChips button.chip[data-value="red"]', { category: 'guofeng', device: 'phone', color: 'red' }, { label: '国风 + 手机 + 红' })
        assertEqual(parseStatus(st.status).total, N_STACK, '手机 + 国风 + 红数量')
        // R17：馆藏 132 后该组合 21 张 > 12，首屏 12 张需加载更多，断言随数据参数化。
        assertEqual(st.cards.length, Math.min(12, N_STACK), '叠加筛选首屏卡片数')
        assertEqual(st.loadMoreVisible, N_STACK > 12, '叠加筛选加载更多显隐应与结果数一致')
        if (st.cards.length < N_STACK) st = await loadMoreUntil(page, N_STACK, '叠加筛选加载更多')
        assertEqual(st.cards.length, N_STACK, '叠加筛选后全部渲染')
        assertDeepEqual(st.cards, model({ category: 'guofeng', device: 'phone', color: 'red' }).map((w) => w.slug), '叠加筛选全量顺序应等于 hot 模型')
        assertEqual(st.loadMoreVisible, false, '全部加载完后不应显示加载更多')
        assertEqual(st.endVisible, true, '全部加载完后应显示结束态')
        assert(st.status.includes(`筛选出 ${N_STACK} 张`), `叠加筛选状态条应「筛选出 ${N_STACK} 张」：${st.status}`)
        assertEqual(st.emptyVisible, false, '有结果不应显示空态')
        assertDeepEqual(st.params, { category: 'guofeng', device: 'phone', color: 'red' }, 'URL 应同步为 category→device→color')
        assertDeepEqual(st.activeCat.filter((v) => v !== 'all'), ['guofeng'], '分类激活态')
        assertDeepEqual(st.activeColor.filter((v) => v !== 'all'), ['red'], '色系激活态')
        assertDeepEqual(st.activeDevice, ['phone'], '设备激活态')
        await shot(page, 'explore-05-combo-phone-guofeng-red')

        // 再加风格 guofeng（国风插画）→ 仍应为 6
        st = await clickExpect(page, '#styleChips button.chip[data-value="guofeng"]', { category: 'guofeng', device: 'phone', color: 'red', style: 'guofeng' }, { label: '再加风格 guofeng' })
        assertEqual(parseStatus(st.status).total, N_STACK_STYLE, '手机 + 国风 + 红 + 国风插画数量')
        if (st.cards.length < N_STACK_STYLE) st = await loadMoreUntil(page, N_STACK_STYLE, '加风格后加载更多')
        assertDeepEqual(st.cards, model({ category: 'guofeng', device: 'phone', color: 'red', style: 'guofeng' }).map((w) => w.slug), '加风格后全量顺序应等于 hot 模型')
        assertDeepEqual(st.params, { category: 'guofeng', device: 'phone', color: 'red', style: 'guofeng' }, 'URL 应含 style')

        // 清空筛选
        await page.locator('#clearFilters').click()
        st = await waitFilter(page, {}, { label: '清空筛选后' })
        assertEqual(st.cards.length, 12, '清空筛选后回 12 张')
        assertEqual(st.activeDevice.join(','), 'all', '清空后设备激活态回 all')
        assertDeepEqual(st.params, {}, '清空后 URL 应无参数')
        assertDeepEqual(st.activeCat.filter((v) => v !== 'all'), [], '清空后无激活分类')
        await shot(page, 'explore-06-after-clear-filters')
        return { details: { steps: { guofeng: N_GUOFENG, 'guofeng+phone': N_GUOFENG_PHONE, 'guofeng+phone+red': N_STACK, 'guofeng+phone+red+style=guofeng': N_STACK_STYLE } } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-06 搜索                                                              */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-06', '搜索：极光=1 / 玄猫=1 / 留白=4 / 天空列车=1 / 国风=14；空白分词 AND 搜索；搜索与筛选叠加；清空恢复', async () => {
      const { page } = await openPage({ name: 'ex06-search' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        const input = page.locator('#searchInput')
        const doSearch = async (q, filter, label, timeout = 7000) => {
          await input.fill(q)
          await input.press('Enter')
          try {
            return await waitFilter(page, { ...filter, query: q }, { label, timeout })
          } catch (e) {
            console.log(`        [retry search] ${q}：${String(e.message).slice(0, 160)}`)
            await input.press('Enter')
            return await waitFilter(page, { ...filter, query: q }, { label, timeout })
          }
        }
        let st = await doSearch('极光', {}, '搜索：极光')
        const jiGuang = model({ query: '极光' })
        assertEqual(st.cards.length, Math.min(12, jiGuang.length), '「极光」首屏命中数应与模型一致')
        assertDeepEqual(st.cards, jiGuang.slice(0, 12).map((w) => w.slug), '「极光」结果顺序应等于模型')
        assertDeepEqual(st.params, { q: '极光' }, '搜索后 URL 应含 q=极光')
        assertEqual(st.loadMoreVisible, jiGuang.length > 12, '加载更多显隐应与结果数一致')
        assertEqual(st.emptyVisible, false, '有结果不应显示空态')
        await shot(page, 'explore-07-search-jiguang')

        st = await doSearch('玄猫', {}, '搜索：玄猫')
        assertDeepEqual(st.cards, model({ query: '玄猫' }).slice(0, 12).map((w) => w.slug), '「玄猫」结果应等于模型')
        st = await doSearch('留白', {}, '搜索：留白')
        const liuBai = model({ query: '留白' })
        assertEqual(st.cards.length, Math.min(12, liuBai.length), '「留白」首屏命中数应与模型一致')
        assertDeepEqual(st.cards, liuBai.slice(0, 12).map((w) => w.slug), '「留白」结果顺序应等于 hot 模型')
        assert(st.status.includes(`筛选出 ${liuBai.length} 张`), `搜索留白状态条：${st.status}`)
        st = await doSearch('天空列车', {}, '搜索：天空列车')
        assertDeepEqual(st.cards, model({ query: '天空列车' }).slice(0, 12).map((w) => w.slug), '「天空列车」结果应等于模型')
        st = await doSearch('国风', {}, '搜索：国风')
        const guoFeng = model({ query: '国风' })
        assertEqual(parseStatus(st.status).total, guoFeng.length, '「国风」命中数应与模型一致（含分类/风格/tag 的 haystack）')
        assertEqual(st.cards.length, Math.min(12, guoFeng.length), '「国风」首屏卡片数')
        assertEqual(st.loadMoreVisible, guoFeng.length > 12, '「国风」加载更多显隐')
        await shot(page, 'explore-08-search-guofeng-14')

        // 多词 AND：国风 手机 → 期望 = 国风 ∧ haystack 含「手机」；「国风 红色」无 → 空态
        st = await doSearch('国风 手机', {}, '搜索：国风 手机', 8000)
        assertEqual(parseStatus(st.status).total, model({ query: '国风 手机' }).length, '多词 AND「国风 手机」命中数')
        assert(st.cards.length === Math.min(12, model({ query: '国风 手机' }).length), '多词搜索首屏卡片数')
        assertDeepEqual(st.params, { q: '国风 手机' }, 'URL q 编码为 + 或 %20 均应解码为空格')
        await shot(page, 'explore-09-search-multi-token')

        // 搜索 + 筛选叠加：先搜 国风，再点手机、红色 → q=国风 & device=phone & color=red
        st = await doSearch('国风', {}, '搜索：国风（叠加前）')
        st = await clickExpect(page, '#deviceTabs button.device-tab[data-device="phone"]', { device: 'phone', query: '国风' }, { label: '国风 + 手机' })
        assertEqual(parseStatus(st.status).total, model({ query: '国风', device: 'phone' }).length, '国风 + 手机 命中数')
        st = await clickExpect(page, '#colorChips button.chip[data-value="red"]', { device: 'phone', color: 'red', query: '国风' }, { label: '国风 + 手机 + 红' })
        assertEqual(parseStatus(st.status).total, model({ query: '国风', device: 'phone', color: 'red' }).length, '搜索+筛选叠加命中数')
        assertDeepEqual(st.params, { device: 'phone', color: 'red', q: '国风' }, 'URL 顺序应为 device→color→q（无 category）')
        assertEqual(st.cards.length, Math.min(12, model({ query: '国风', device: 'phone', color: 'red' }).length), '搜索+筛选叠加首屏卡片数')

        // 清空搜索框：q 清空但保留筛选
        await input.fill('')
        await input.press('Enter')
        st = await waitFilter(page, { device: 'phone', color: 'red' }, { label: '清空搜索保留筛选' })
        assert(!('q' in st.params), '清空搜索后 URL 不应含 q')
        assert(st.status.includes('筛选出'), '清空 q 后仍应保留筛选态')
        await shot(page, 'explore-10-search-cleared-keep-filters')
        return { details: { hits: { 极光: 1, 玄猫: 1, 留白: 4, 天空列车: 1, 国风: 14, '国风 手机': model({ query: '国风 手机' }).length } } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-07 空态 + 重置                                                        */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-07', '空态：无结果时显示 #galleryEmpty（含可操作「重置全部筛选」）、0 卡、隐藏加载更多/结束态、状态条 0；点重置回 36/12 且 URL 干净', async () => {
      const { page } = await openPage({ name: 'ex07-empty' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        const input = page.locator('#searchInput')
        const q = 'zzzz不存在的壁纸关键词'
        await input.fill(q)
        await input.press('Enter')
        let st
        try {
          st = await poll(
            () => galleryState(page),
            (s) => s.emptyVisible && s.cards.length === 0 && s.status.length > 0,
            7000,
            '空态出现（0 卡 + #galleryEmpty + 状态条筛选出 0 张）',
          )
        } catch (e) {
          console.log('        [empty debug]', JSON.stringify(await galleryState(page)).slice(0, 600))
          throw e
        }
        assertEqual(st.cards.length, 0, '空态时不应渲染卡片')
        assertEqual(st.emptyVisible, true, '空态容器应可见')
        assertEqual(st.loadMoreVisible, false, '空态时应隐藏加载更多')
        assertEqual(st.endVisible, false, '空态时不应显示结束态')
        assertDeepEqual(st.params, { q }, '空态 URL 仍应保留 q')
        assert(st.status.includes('没有找到'), `空态状态条应提示没有找到匹配的壁纸：${st.status}`)
        const emptyText = await page.evaluate(() => (document.querySelector('#galleryEmpty')?.innerText || '').replace(/\s+/g, ' ').trim())
        assert(emptyText.length > 6, `空态应有文案：${emptyText}`)
        assert((await page.locator('#emptyReset').count()) >= 1, '空态应有 #emptyReset「重置全部筛选」按钮')
        assert((await page.locator('#emptyReset').innerText()).includes('重置'), `#emptyReset 文案应含重置：${await page.locator('#emptyReset').innerText()}`)
        await shot(page, 'explore-11-empty-state')

        await page.locator('#emptyReset').first().click()
        st = await waitFilter(page, {}, { label: '空态重置' })
        assertEqual(st.cards.length, 12, '空态重置后应回 12 张')
        assertEqual(st.emptyVisible, false, '重置后空态应隐藏')
        assertEqual(st.search, '', '重置后搜索框应清空')
        assertDeepEqual(st.params, {}, '重置后 URL 应回到无参数')
        await shot(page, 'explore-12-after-empty-reset')
        return { details: { emptyText: emptyText.slice(0, 120) } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-08 排序                                                              */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-08', '排序：hot/new/old 前 12 顺序与模型一致；排序与筛选叠加保留；URL sort 参数；回 hot 省略 sort', async () => {
      const { page } = await openPage({ name: 'ex08-sort' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        const sel = page.locator('#sortSelect')
        await sel.selectOption('new')
        let st = await waitFilter(page, { sort: 'new' }, { label: '排序 new' })
        assertDeepEqual(st.cards, model({ sort: 'new' }).map((w) => w.slug).slice(0, 12), 'new 前 12 顺序')
        assertDeepEqual(st.params, { sort: 'new' }, 'URL sort=new')
        // 排序不算筛选：仅切 sort 时状态条仍是「显示 12 / 36 张」，不显示「清空筛选」
        assertEqual(st.status, `显示 12 / ${N_ALL} 张`, '仅排序时状态条不应变为筛选态')
        assertEqual(st.clearVisible, false, '仅排序时不应显示「清空筛选」')
        const newDates = st.cards.map((slug) => dateNum(BY_SLUG.get(slug).date))
        assertEqual(newDates.every((v, i) => i === 0 || v <= newDates[i - 1]), true, 'new 应按日期降序')
        await shot(page, 'explore-13-sort-new')

        await sel.selectOption('old')
        st = await waitFilter(page, { sort: 'old' }, { label: '排序 old' })
        assertDeepEqual(st.cards, model({ sort: 'old' }).map((w) => w.slug).slice(0, 12), 'old 前 12 顺序')
        assertDeepEqual(st.params, { sort: 'old' }, 'URL sort=old')
        const oldDates = st.cards.map((slug) => dateNum(BY_SLUG.get(slug).date))
        assertEqual(oldDates.every((v, i) => i === 0 || v >= oldDates[i - 1]), true, 'old 应按日期升序')
        await shot(page, 'explore-14-sort-old')

        // 排序 + 筛选叠加：old + 手机 → 筛选保留、顺序 old、URL 同时含 device/sort
        st = await clickExpect(page, '#deviceTabs button.device-tab[data-device="phone"]', { sort: 'old', device: 'phone' }, { label: '排序 old + 手机' })
        assertEqual(parseStatus(st.status).total, N_PHONE, 'old + 手机数量')
        assertDeepEqual(st.cards, model({ sort: 'old', device: 'phone' }).map((w) => w.slug).slice(0, 12), 'old+手机 前 12 顺序')
        assertDeepEqual(st.params, { device: 'phone', sort: 'old' }, 'URL 应同时含 device 与 sort')
        assertEqual(st.sort, 'old', '切换设备后排序应保持 old')
        await shot(page, 'explore-15-sort-old-phone')

        // 回 hot：sort 从 URL 消失
        await sel.selectOption('hot')
        st = await waitFilter(page, { sort: 'hot', device: 'phone' }, { label: '回 hot' })
        assertDeepEqual(st.params, { device: 'phone' }, 'hot 默认值不应写入 URL')
        assertDeepEqual(st.cards, model({ device: 'phone' }).map((w) => w.slug).slice(0, 12), '回 hot 后手机前 12 顺序')
        await shot(page, 'explore-16-sort-back-hot')
        return { details: { newTop3: model({ sort: 'new' }).slice(0, 3).map((w) => w.slug), oldTop3: model({ sort: 'old' }).slice(0, 3).map((w) => w.slug) } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-09 加载更多                                                          */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-09', '加载更多：12 → 24 → 36，追加不重复不丢序；全量后隐藏按钮/显示结束态；切筛选重置 12；刷新回 12；手机 20 张加载到底', async () => {
      const { page } = await openPage({ name: 'ex09-loadmore' })
      try {
        let st = await waitFilter(page, {}, { label: '初始' })
        const first12 = st.cards.slice()
        await page.locator('#loadMore').click()
        st = await expectCardsLength(page, 24, 'more')
        assertDeepEqual(st.cards.slice(0, 12), first12, '加载更多后原有 12 张应原位保留')
        assertDeepEqual(st.cards, model({}).map((w) => w.slug).slice(0, 24), '24 张应为 hot 前 24 顺序')
        assert(st.status.includes(`显示 24 / ${N_ALL} 张`), `24 张状态条：${st.status}`)
        assertEqual(st.loadMoreVisible, true, '24 张时仍应显示加载更多')
        assertEqual(st.endVisible, false, '24 张时不应显示结束态')
        await shot(page, 'explore-17-loadmore-24')

        st = await loadMoreUntil(page, N_ALL, 'more')
        assertEqual(new Set(st.cards).size, N_ALL, '全量不应重复')
        assertDeepEqual(st.cards, model({}).map((w) => w.slug), '36 张应为 hot 全量顺序')
        assert(st.status.includes(`显示 ${N_ALL} / ${N_ALL} 张`), `全量状态条：${st.status}`)
        assertEqual(st.loadMoreVisible, false, '全部加载后应隐藏加载更多')
        assertEqual(st.endVisible, true, '全部加载后应显示结束态')
        assert(st.endText.length > 0, '结束态应有文案')
        await shot(page, 'explore-18-loadmore-36-end')

        // 切筛选 → 分页重置
        st = await clickExpect(page, '#deviceTabs button.device-tab[data-device="phone"]', { device: 'phone' }, { label: '36 后切手机' })
        assertEqual(st.cards.length, 12, '切筛选后应重置回 12 张')
        assertEqual(st.loadMoreVisible, true, '切筛选后应重新显示加载更多')
        assertEqual(st.endVisible, false, '切筛选后结束态应隐藏')
        st = await loadMoreUntil(page, N_PHONE, 'more')
        assert(st.cards.length === N_PHONE && new Set(st.cards).size === N_PHONE, '手机加载更多后应无重复')
        assertEqual(st.status, statusText({ device: 'phone' }, N_PHONE), '手机加载完状态条')
        assertEqual(st.endVisible, true, '手机加载完应显示结束态')
        assertEqual(st.loadMoreVisible, false, '手机加载完应隐藏加载更多')

        // 刷新（URL 带 device=phone）→ 分页重置为 12
        await reloadPage(page, '/explore?device=phone')
        st = await waitFilter(page, { device: 'phone' }, { label: '刷新后' })
        assertEqual(st.cards.length, 12, '刷新后分页应重置为 12 张')
        assertEqual(st.loadMoreVisible, true, '刷新后应重新显示加载更多')
        assertEqual(st.endVisible, false, '刷新后不应显示结束态')
        await shot(page, 'explore-19-reload-resets-pagination')
        return { details: { sequence: [12, 24, N_ALL], phone: N_PHONE } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-10 详情弹层：字段 / 键盘循环 / 焦点 / 遮罩 / 完整筛选序列             */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-10', '详情弹层：卡片打开字段齐全（标题/副题/作者/角色/日期/描述/标签/设备/画幅/分辨率/题材/色系/风格/序号/图片 alt）；焦点进弹层且 Tab 不出圈、滚动锁定；下一张/上一张/方向键按 36 张循环；Esc/遮罩/#wdClose 关闭且焦点回触发元素、滚动位置不变；手机筛选下按完整 20 张序列循环（含未加载页）', async () => {
      const { page } = await openPage({ name: 'ex10-dialog' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        const me0 = await apiMe(page)
        const lk = (w) => ({ liked: me0.likedSlugs.includes(w.slug), count: me0.counts[w.slug] ?? w.likes })
        const seq = model({})
        const w0 = seq[0]
        const card = page.locator(`#gallery article.work-card[data-slug="${w0.slug}"] a.work-open[data-open-work]`)
        await card.scrollIntoViewIfNeeded()
        await sleep(200)
        const scrollBefore = await page.evaluate(() => Math.round(window.scrollY))
        await card.click()
        let d = await poll(
          () => dialogState(page),
          (v) => v.open && v.title === w0.title && v.imgComplete,
          7000,
          `打开 ${w0.slug} 详情（字段/图片加载完成）`,
        )
        assertDialogWork(d, w0, seq, '卡片打开', lk(w0))
        assertEqual(d.submitOpen, false, '同时只应开一个 dialog')
        // 滚动锁在 React effect 里加；dialog.open 变 true 与加锁之间可能有 1–2ms 间隔。
        d = await poll(() => dialogState(page), (v) => v.htmlClass.includes('fg-scroll-locked'), 2000, '打开后 html 加 fg-scroll-locked 滚动锁')
        assert(d.htmlClass.includes('fg-scroll-locked'), `打开后 html 应有 fg-scroll-locked：${d.htmlClass}`)
        assertEqual(d.htmlOverflow, 'hidden', '打开后 html overflow 应为 hidden（锁定背景滚动）')
        assertEqual(d.scrollY, scrollBefore, '打开详情不应改变背景滚动位置')

        // 初始焦点进入弹层（#wdClose），Tab 焦点圈不逃出 dialog
        let f = await poll(() => focusState(page), (v) => v && v.inDialog, 2500, '打开后焦点进入弹层')
        assertEqual(f.inWorkDialog, true, '焦点应在 #workDialog 内')
        assertEqual(f.id, 'wdClose', '打开后初始焦点应在 #wdClose')
        for (let i = 0; i < 5; i++) {
          await page.keyboard.press('Tab')
          const fi = await focusState(page)
          assertEqual(fi.inWorkDialog, true, `第 ${i + 1} 次 Tab 后焦点不应离开弹层（实际 ${fi.tag}#${fi.id}「${fi.text}」）`)
        }

        // 下一张 → 第 2 张（字段/alt/序号跟着换）
        await page.locator('#wdNext').click()
        d = await poll(
          () => dialogState(page),
          (v) => v.open && v.title === seq[1].title && v.imgComplete,
          5000,
          '点「下一张」→ 第 2 张',
        )
        assertDialogWork(d, seq[1], seq, '下一张', lk(seq[1]))
        // 上一张 → 回第 1 张
        await page.locator('#wdPrev').click()
        d = await poll(
          () => dialogState(page),
          (v) => v.open && v.title === w0.title && v.imgComplete,
          5000,
          '点「上一张」→ 回第 1 张',
        )
        assertDeepEqual(parseIndexText(d.index), { n: 1, total: N_ALL }, '上一张回第 1 张后的编号')
        // 首张再按上一张 → 循环到 36/36
        await page.locator('#wdPrev').click()
        d = await poll(
          () => dialogState(page),
          (v) => v.open && v.title === seq[N_ALL - 1].title && v.imgComplete,
          5000,
          '首张再上一张 → 循环到末张',
        )
        assertDialogWork(d, seq[N_ALL - 1], seq, '循环上一张', lk(seq[N_ALL - 1]))
        await shot(page, 'explore-20-dialog-work')
        // 键盘：→ 从 36/36 循环回 1/36；← 回 36/36
        await page.keyboard.press('ArrowRight')
        d = await poll(
          () => dialogState(page),
          (v) => v.open && v.title === w0.title && v.imgComplete,
          5000,
          '→ 键从 36/36 循环回 1/36',
        )
        assertDeepEqual(parseIndexText(d.index), { n: 1, total: N_ALL }, '→ 键循环后的编号')
        await page.keyboard.press('ArrowLeft')
        d = await poll(
          () => dialogState(page),
          (v) => v.open && v.title === seq[N_ALL - 1].title && v.imgComplete,
          5000,
          '← 键回末张',
        )
        assertDeepEqual(parseIndexText(d.index), { n: N_ALL, total: N_ALL }, '← 键后的编号')

        // Esc 关闭 + 焦点归还触发卡片链接 + 滚动位置保持
        await page.keyboard.press('Escape')
        // 原生 close 事件排队后 handleNativeClose 才同步解锁（实测比 dialog.open=false 晚约 2ms），
        // 所以这里等到滚动锁真正移除，而不是在 open 刚变 false 的那一帧断言。
        d = await poll(
          () => dialogState(page),
          (v) => !v.open && !v.dialogOpen && !v.htmlClass.includes('fg-scroll-locked'),
          5000,
          'Esc 关闭详情弹层并移除 fg-scroll-locked 滚动锁',
        )
        assert(!d.htmlClass.includes('fg-scroll-locked'), '关闭后应移除 fg-scroll-locked 滚动锁')
        f = await poll(
          () => focusState(page),
          (v) => v && !v.inDialog && v.openWork === w0.slug,
          3000,
          'Esc 关闭后焦点回到触发卡片链接',
        )
        assertEqual(f.inCard, true, 'Esc 关闭后焦点应回到卡片链接')
        assertEqual(await page.evaluate(() => location.pathname + location.search), '/explore', '打开/关闭详情不应改变 URL')
        assertEqual(await page.evaluate(() => Math.round(window.scrollY)), scrollBefore, 'Esc 关闭后滚动位置应保持')

        // 重新打开 → 点遮罩 (8,8) 关闭 + 焦点归还
        await card.click()
        await poll(() => dialogState(page), (v) => v.open && v.title === w0.title, 5000, '重新打开详情')
        await sleep(200)
        await page.mouse.click(8, 8)
        await poll(() => dialogState(page), (v) => !v.open && !v.dialogOpen, 5000, '点遮罩关闭详情')
        await poll(() => focusState(page), (v) => v && !v.inDialog && v.openWork === w0.slug, 3000, '遮罩关闭后焦点回到触发卡片链接')

        // 重新打开 → #wdClose 关闭 + 焦点归还
        await card.click()
        await poll(() => dialogState(page), (v) => v.open && v.title === w0.title, 5000, '再次打开详情')
        await page.locator('#wdClose').click()
        await poll(() => dialogState(page), (v) => !v.open && !v.dialogOpen, 5000, '点 #wdClose 关闭详情')
        await poll(() => focusState(page), (v) => v && !v.inDialog && v.openWork === w0.slug, 3000, '关闭按钮关闭后焦点回到触发卡片链接')

        // 手机筛选（20 张，初始只加载 12 张）→ 详情序列 = 完整筛选结果 20 张（不是仅已加载的 12 张）
        await clickExpect(page, '#deviceTabs button.device-tab[data-device="phone"]', { device: 'phone' }, { label: '切换手机后' })
        const pseq = model({ device: 'phone' })
        assertEqual(pseq.length, N_PHONE, '手机筛选数量')
        const pw = pseq[0]
        await page.locator(`#gallery article.work-card[data-slug="${pw.slug}"] a.work-open[data-open-work]`).click()
        d = await poll(() => dialogState(page), (v) => v.open && v.title === pw.title, 5000, '手机筛选下打开首张')
        assertDeepEqual(parseIndexText(d.index), { n: 1, total: N_PHONE }, '手机筛选下详情编号应为 01 / 完整筛选列表')
        await page.locator('#wdPrev').click()
        d = await poll(
          () => dialogState(page),
          (v) => v.open && v.title === pseq[N_PHONE - 1].title,
          5000,
          '手机筛选下上一张应循环到第 20 张（含尚未加载的第 13–20 张）',
        )
        assertDeepEqual(parseIndexText(d.index), { n: N_PHONE, total: N_PHONE }, '手机筛选循环到末张')
        await page.keyboard.press('Escape')
        await poll(() => dialogState(page), (v) => !v.open, 5000, '关闭手机筛选下的详情')
        return { details: { sequence: seq.length, first: w0.slug, wrap: ['← from 1 → last', '→ from last → 1'], phoneSequence: pseq.length } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-11 精选 / 榜单 / 专题 / 品类卡 / 热门词 / 设备 CTA / 页脚快捷        */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-11', '首页各入口：今日精选 3 个打开详情且序号=当前 hot 序列；人气榜 6 行随全部/手机/电脑切换；专题 3 个套用集合筛选（红 19 / 山河 9 / 赛博 9）；品类卡→category 筛选并滚到 #gallery；热门词/设备 CTA/页脚快捷→重置并只保留该项', async () => {
      const { page } = await openPage({ name: 'ex11-entries' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        const hot = model({})
        const galleryInView = () =>
          page.evaluate(() => {
            const g = document.getElementById('gallery')
            if (!g) return null
            const r = g.getBoundingClientRect()
            return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }
          })
        const waitGalleryInView = (label) =>
          poll(() => galleryInView(), (v) => v && v.top < v.vh * 0.75 && v.bottom > 80, 5000, `${label} → 滚动到 #gallery`)

        // —— 今日精选 3 个入口 ——
        const feat = await page.evaluate(() =>
          Array.from(document.querySelectorAll('#featured a.feature-open[data-open-work]')).map((a) => ({
            slug: a.getAttribute('data-open-work'),
            href: a.getAttribute('href'),
          })),
        )
        assertEqual(feat.length, 3, '今日精选应有 3 个可打开入口')
        assertDeepEqual(feat.map((f) => f.slug), FEATURED_SLUGS, '精选入口顺序应与 site.featured.picks 一致')
        for (const f0 of feat) assertEqual(f0.href, `/wallpaper/${f0.slug}`, `精选 ${f0.slug} 的 href 应为独立详情页`)
        for (const f0 of feat) {
          const fw = BY_SLUG.get(f0.slug)
          await page.locator(`#featured a.feature-open[data-open-work="${f0.slug}"]`).click()
          let d = await poll(() => dialogState(page), (v) => v.open && v.title === fw.title, 5000, `点精选 ${f0.slug} 打开详情`)
          assertDeepEqual(parseIndexText(d.index), seqPos(hot, f0.slug), `精选 ${f0.slug} 打开的序号应为 hot 全库序列位置`)
          assertEqual(page.url().split('?')[0].endsWith('/explore'), true, '精选打开详情不应离开 /explore')
          await page.keyboard.press('Escape')
          await poll(() => dialogState(page), (v) => !v.open, 5000, `关闭精选 ${f0.slug} 详情`)
          await poll(() => focusState(page), (v) => v && v.openWork === f0.slug, 3000, `精选 ${f0.slug} 详情关闭后焦点回入口`)
        }

        // —— 人气榜：默认全部 → 前 6 = hot 前 6；切手机 / 电脑 → 行跟着变；仍打开详情并定位 hot 序列 ——
        const rankRows = () =>
          page.evaluate(() =>
            Array.from(document.querySelectorAll('#ranking .rank-row[data-open-work]')).map((a) => ({
              slug: a.getAttribute('data-open-work'),
              href: a.getAttribute('href'),
            })),
          )
        const rankPressed = () =>
          page.evaluate(() =>
            Object.fromEntries(
              Array.from(document.querySelectorAll('#rankTabs button[data-rank-device]')).map((b) => [
                b.getAttribute('data-rank-device'),
                b.getAttribute('aria-pressed'),
              ]),
            ),
          )
        let rows = await rankRows()
        assertDeepEqual(rows.map((r) => r.slug), hot.slice(0, 6).map((w) => w.slug), '默认人气榜 6 行应为 hot 前 6')
        for (const r of rows) assertEqual(r.href, `/wallpaper/${r.slug}`, `榜单 ${r.slug} href`)
        assertDeepEqual(await rankPressed(), { all: 'true', phone: 'false', desktop: 'false' }, '默认榜单 tab 的 aria-pressed')
        await page.locator(`#ranking .rank-row[data-open-work="${rows[0].slug}"]`).click()
        let d = await poll(() => dialogState(page), (v) => v.open && v.title === BY_SLUG.get(rows[0].slug).title, 5000, '点榜单第 1 行打开详情')
        assertDeepEqual(parseIndexText(d.index), seqPos(hot, rows[0].slug), '榜单打开的序号应为当前 hot 全库序列位置')
        await page.keyboard.press('Escape')
        await poll(() => dialogState(page), (v) => !v.open, 5000, '关闭榜单详情')
        await poll(() => focusState(page), (v) => v && v.openWork === rows[0].slug, 3000, '榜单详情关闭后焦点回榜单行')

        for (const dev of ['phone', 'desktop']) {
          await page.locator(`#rankTabs button[data-rank-device="${dev}"]`).click()
          const exp = model({ device: dev }).slice(0, 6).map((w) => w.slug)
          rows = await poll(
            () => rankRows(),
            (r) => r.map((x) => x.slug).join('|') === exp.join('|'),
            5000,
            `人气榜切 ${dev} → 前 6 行`,
          )
          assertDeepEqual(await rankPressed(), { all: 'false', phone: String(dev === 'phone'), desktop: String(dev === 'desktop') }, `人气榜 ${dev} tab 的 aria-pressed`)
          const hd = await page.locator(`#ranking .rank-row[data-open-work="${rows[0].slug}"]`).getAttribute('href')
          assertEqual(hd, `/wallpaper/${rows[0].slug}`, `人气榜 ${dev} 行 href`)
          // 榜单是入口，不改变画廊筛选
          const gs = await galleryState(page)
          assertDeepEqual(gs.params, {}, `切换人气榜 ${dev} 不应改变画廊筛选 URL`)
          assertEqual(gs.cards.length, 12, `切换人气榜 ${dev} 不应改变画廊卡片数`)
          await page.locator(`#ranking .rank-row[data-open-work="${rows[0].slug}"]`).click()
          d = await poll(() => dialogState(page), (v) => v.open && v.title === BY_SLUG.get(rows[0].slug).title, 5000, `人气榜 ${dev} 打开第 1 行详情`)
          assertDeepEqual(parseIndexText(d.index), seqPos(hot, rows[0].slug), `人气榜 ${dev} 打开的序号应为 hot 全库序列位置（全局筛选 all）`)
          await page.keyboard.press('Escape')
          await poll(() => dialogState(page), (v) => !v.open, 5000, `关闭人气榜 ${dev} 详情`)
          await poll(() => focusState(page), (v) => v && v.openWork === rows[0].slug, 3000, `人气榜 ${dev} 详情关闭后焦点回榜单行`)
        }
        await page.locator('#rankTabs button[data-rank-device="all"]').click()
        await poll(
          () => rankRows(),
          (r) => r.map((x) => x.slug).join('|') === hot.slice(0, 6).map((w) => w.slug).join('|'),
          5000,
          '人气榜切回全部 → 前 6 行恢复 hot 前 6',
        )

        // —— 专题 3 个：套用集合筛选（重置其余条件）并滚到画廊 ——
        for (const c of COLLECTIONS) {
          const cf = c.filter || {}
          const input = { ...(cf.category ? { category: cf.category } : {}), ...(cf.color ? { color: cf.color } : {}) }
          const exp = model(input)
          assert(exp.length > 0, `专题 ${c.id} 的数据前提：应有匹配作品`)
          await clickAfterScrollSettles(page, page.locator(`#collectionGrid button.collection-btn[data-collection="${c.id}"]`).first())
          const st = await waitFilter(page, input, { label: `专题 ${c.id} → ${JSON.stringify(input)}` })
          assertEqual(parseStatus(st.status).total, exp.length, `专题 ${c.id} 结果数应为 ${exp.length}`)
          await waitGalleryInView(`专题 ${c.id}`)
          await page.locator('#clearFilters').click()
          await waitFilter(page, {}, { label: `专题 ${c.id} 后清空筛选` })
        }

        // —— 品类卡（国风）→ category=guofeng（8 张，重置其余条件）并滚到画廊 ——
        await clickAfterScrollSettles(page, page.locator('#categoryGrid button.cat-card[data-category-card="guofeng"]').first())
        const catSt = await waitFilter(page, { category: 'guofeng' }, { label: '品类卡 guofeng' })
        assertEqual(parseStatus(catSt.status).total, N_GUOFENG, '品类卡国风数量')
        await waitGalleryInView('品类卡 国风')
        await page.locator('#clearFilters').click()
        await waitFilter(page, {}, { label: '品类卡后清空筛选' })

        // —— Hero 热门词：重置其余条件，只保留 query ——
        const qk = await page.locator('.hero-keywords [data-quick-query]').first().getAttribute('data-quick-query')
        assert(qk && qk.length > 0, 'Hero 热门词应有非空 data-quick-query')
        await clickAfterScrollSettles(page, page.locator('.hero-keywords [data-quick-query]').first())
        const qSt = await waitFilter(page, { query: qk }, { label: `热门词「${qk}」` })
        assertEqual(qSt.search, qk, '热门词点击后搜索框应显示该词')
        await waitGalleryInView(`热门词「${qk}」`)

        // —— Hero 设备 CTA（手机）→ 重置其余条件（含 query）只保留 device=phone ——
        await clickAfterScrollSettles(page, page.locator('.device-cta[data-quick-device="phone"]').first())
        const devSt = await waitFilter(page, { device: 'phone' }, { label: 'Hero 设备 CTA 手机' })
        assertEqual(devSt.search, '', '设备 CTA 应清空搜索词')
        await waitGalleryInView('Hero 设备 CTA 手机')

        // —— 页脚快捷：设备 desktop → 清空其余；再页脚品类 guofeng → 只保留 category ——
        await clickAfterScrollSettles(page, page.locator('footer a[data-quick-device="desktop"]').first())
        await waitFilter(page, { device: 'desktop' }, { label: '页脚 电脑壁纸快捷' })
        await waitGalleryInView('页脚 电脑壁纸快捷')
        await clickAfterScrollSettles(page, page.locator('footer a[data-quick-category="guofeng"]').first())
        const footSt = await waitFilter(page, { category: 'guofeng' }, { label: '页脚 国风品类快捷' })
        assertEqual(footSt.search, '', '页脚品类快捷应清空搜索词')
        await waitGalleryInView('页脚 国风品类快捷')
        await shot(page, 'explore-21-footer-quick-guofeng')
        return { details: { featured: feat.map((f) => f.slug), rankTop6: hot.slice(0, 6).map((w) => w.slug), collections: COLLECTIONS.map((c) => ({ id: c.id, count: model(c.filter || {}).length })) } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-12 深链 / URL 规范化 / history 语义                                   */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-12', '深链与 URL 同步：带 device+category+color+sort=old 的 URL 直开即呈现 6 张/筛选高亮/状态条；改排序用 replaceState 不增历史；非法参数规范化回默认并回写 /explore；query 别名归一化为 q；q+device+sort 组合深链结果与模型一致', async () => {
      const { page } = await openPage({ url: '/explore?device=phone&category=guofeng&color=red&sort=old', name: 'ex12-deeplink' })
      try {
        const input1 = { device: 'phone', category: 'guofeng', color: 'red', sort: 'old' }
        let st = await waitFilter(page, input1, { label: '深链 4 参数' })
        const deepN = model(input1).length
        // R17：馆藏 132 后深链组合 21 张 > 12，首屏仍是 12，需先加载更多再比对完整顺序。
        assertEqual(st.cards.length, Math.min(12, deepN), '深链 4 参数首屏卡片数')
        if (st.cards.length < deepN) st = await loadMoreUntil(page, deepN, '深链 4 参数加载更多')
        assertDeepEqual(st.cards, model(input1).map((w) => w.slug), '深链 4 参数结果与模型一致')
        assertEqual(st.cards.length, deepN, '深链 4 参数结果数')
        assertEqual(st.activeDevice.join(','), 'phone', '深链后设备 tab 高亮 phone')
        assertEqual(st.sort, 'old', '深链后排序控件应为 old')
        await shot(page, 'explore-22-deeplink-sort-old')

        // replaceState：改排序后 URL 变、history.length 不变（不新增记录）
        const h0 = await page.evaluate(() => history.length)
        const sel = page.locator('#sortSelect')
        await sel.selectOption('new')
        st = await waitFilter(page, { ...input1, sort: 'new' }, { label: '深链后改排序 new' })
        const expNew = model({ ...input1, sort: 'new' })
        assertEqual(st.cards.length, Math.min(12, expNew.length), '改排序 new 后首屏卡片数（排序切换重置分页）')
        if (st.cards.length < expNew.length) st = await loadMoreUntil(page, expNew.length, '改排序 new 后加载更多')
        assertDeepEqual(st.cards, model({ ...input1, sort: 'new' }).map((w) => w.slug), '改排序 new 后顺序')
        assertEqual(st.params.sort, 'new', '改排序后 URL 应 sort=new')
        assertEqual(await page.evaluate(() => history.length), h0, '筛选/排序变化应使用 replaceState（history.length 不变）')

        // 非法参数：全部规范化回默认，URL 回写为 /explore
        await reloadPage(page, '/explore?device=tablet&category=nope&color=x&style=y&sort=random&q=%20%20')
        st = await waitFilter(page, {}, { label: '非法参数规范化' })
        assertDeepEqual(st.params, {}, '非法参数规范化后 URL 应回到 /explore（无参数）')
        assertEqual(new URL(page.url()).pathname, '/explore', '非法参数页面 pathname 仍为 /explore')
        assertEqual(st.search, '', '纯空白 q 应被清理为空')

        // query 别名 → q 归一化
        await reloadPage(page, `/explore?query=${encodeURIComponent('极光')}`)
        st = await waitFilter(page, { query: '极光' }, { label: 'query 别名' })
        assertEqual(st.search, '极光', 'query 别名应填回搜索框')
        assertDeepEqual(st.params, { q: '极光' }, 'query 别名应归一化为 URL 的 q 参数')
        assertEqual(st.cards.length, model({ query: '极光' }).length, 'query=极光 结果数')

        // q + device + sort 组合深链
        const exp3 = model({ query: '月', device: 'phone', sort: 'new' })
        assert(exp3.length > 0, '数据前提：q=月 + 手机 + sort=new 应有结果')
        await reloadPage(page, `/explore?q=${encodeURIComponent('月')}&device=phone&sort=new`)
        st = await waitFilter(page, { query: '月', device: 'phone', sort: 'new' }, { label: 'q+device+sort 组合深链' })
        // R9：馆藏 68 后该组合命中 >12 条，深链首屏仍是 12，需先加载更多再比对完整顺序。
        if (st.cards.length < exp3.length) st = await loadMoreUntil(page, exp3.length, 'q+device+sort 组合深链加载更多')
        assertDeepEqual(st.cards, exp3.map((w) => w.slug), 'q+device+sort 组合深链：结果顺序')
        assertEqual(st.search, '月', '组合深链搜索框应为 月')
        assertDeepEqual(st.params, { device: 'phone', q: '月', sort: 'new' }, '组合深链 URL 参数')
        await shot(page, 'explore-23-deeplink-q-combo')
        return { details: { deepLink: input1, count: deepN, invalidNormalizedTo: '/explore' } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-13 喜欢：切换 / 刷新保持 / 弹层同步 / 取消                               */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-13', '喜欢：卡片 ♥ aria-pressed+计数 +1 → /api/me 与 likes.json 记录访客 → 刷新后仍为已喜欢 → 弹层 #wdLike 取消（-1、label 变回「喜欢…」、卡片同步）→ 刷新仍取消且 likes.json 清空 → 卡片再点两次来回切换并持久化', async () => {
      const { page } = await openPage({ name: 'ex13-like' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        const me0 = await apiMe(page)
        const w = model({})[0]
        const slug = w.slug
        const title = w.title
        const base = me0.counts?.[slug] ?? w.likes
        assert(!(me0.likedSlugs || []).includes(slug), `数据前提：${slug} 初始应为未喜欢（实际 likedSlugs 已含）`)
        const likeSel = `#gallery button.like-btn[data-like="${slug}"]`
        assertEqual(await page.locator(likeSel).count(), 1, `卡片喜欢按钮 ${likeSel} 应存在`)
        const initial = await likeUiState(page, slug)
        assertEqual(initial.pressed, 'false', '初始卡片 aria-pressed=false')
        assertEqual(initial.count, fmt(base), '初始卡片喜欢数=种子值')
        assertEqual(initial.label, `喜欢《${title}》`, '初始卡片 aria-label')

        // 1) 卡片点赞
        await page.locator(likeSel).click()
        let ui = await poll(
          () => likeUiState(page, slug),
          (v) => v.pressed === 'true' && v.count === fmt(base + 1),
          6000,
          '卡片点赞 → aria-pressed=true 且计数 +1',
        )
        assertEqual(ui.label, `取消喜欢《${title}》`, '点赞后 aria-label 应变为「取消喜欢…」')
        let me = await apiMe(page)
        assert((me.likedSlugs || []).includes(slug), '/api/me likedSlugs 应含该 slug')
        assertEqual(me.counts?.[slug], base + 1, '/api/me counts 应 +1')
        let lj = await poll(
          () => readStateFile('likes.json'),
          (j) => (j?.bySlug?.[slug] || []).length === 1,
          4000,
          'likes.json 记录 1 个喜欢访客',
        )
        assertEqual(lj.bySlug[slug].length, 1, 'likes.json bySlug[slug] 应只有当前访客 1 条')

        // 2) 刷新后保持
        await reloadPage(page, '/explore')
        await waitFilter(page, {}, { label: '点赞后刷新' })
        ui = await poll(
          () => likeUiState(page, slug),
          (v) => v.pressed === 'true' && v.count === fmt(base + 1),
          6000,
          '刷新后喜欢态保持（aria-pressed=true、计数 +1）',
        )
        me = await apiMe(page)
        assert((me.likedSlugs || []).includes(slug), '刷新后 /api/me 仍应含该 slug')
        assertEqual(me.counts?.[slug], base + 1, '刷新后 /api/me counts 仍为 +1')

        // 3) 弹层内取消
        await page.locator(`#gallery article.work-card[data-slug="${slug}"] a.work-open[data-open-work]`).click()
        let d = await poll(() => dialogState(page), (v) => v.open && v.title === title && v.imgComplete, 6000, '打开已喜欢作品的详情')
        ui = await likeUiState(page, slug)
        assertEqual(ui.wdPressed, 'true', '弹层 #wdLike aria-pressed 应为 true')
        assertEqual(ui.wdCount, fmt(base + 1), '弹层喜欢数应为 +1')
        assertEqual(d.likeLabel, `取消喜欢《${title}》`, '弹层点赞后 aria-label 应为取消喜欢')
        await page.locator('#wdLike').click()
        ui = await poll(
          () => likeUiState(page, slug),
          (v) => v.wdPressed === 'false' && v.wdCount === fmt(base) && v.pressed === 'false' && v.count === fmt(base),
          6000,
          '弹层取消喜欢 → 弹层与卡片同步回未喜欢、计数 -1',
        )
        d = await dialogState(page)
        assertEqual(d.open, true, '取消喜欢后详情弹层应保持打开')
        assertEqual(d.likeLabel, `喜欢《${title}》`, '取消后弹层 aria-label 应回「喜欢…」')
        me = await apiMe(page)
        assert(!(me.likedSlugs || []).includes(slug), '取消后 /api/me 不应再含该 slug')
        assertEqual(me.counts?.[slug], base, '取消后 /api/me counts 应回基数')
        lj = await poll(
          () => readStateFile('likes.json'),
          (j) => (j?.bySlug?.[slug] || []).length === 0,
          4000,
          'likes.json 取消后无该 slug 访客',
        )
        assertEqual((lj.bySlug[slug] || []).length, 0, 'likes.json bySlug[slug] 应为空')
        await page.keyboard.press('Escape')
        await poll(() => dialogState(page), (v) => !v.open, 5000, '关闭弹层')

        // 4) 刷新后仍为取消
        await reloadPage(page, '/explore')
        await waitFilter(page, {}, { label: '取消后刷新' })
        ui = await poll(
          () => likeUiState(page, slug),
          (v) => v.pressed === 'false' && v.count === fmt(base),
          6000,
          '取消后刷新仍为未喜欢、计数回基数',
        )
        me = await apiMe(page)
        assert(!(me.likedSlugs || []).includes(slug), '刷新后 /api/me 不应含该 slug')
        assertEqual(me.counts?.[slug], base, '刷新后 /api/me counts 回基数')

        // 5) 卡片再来回切两次
        await page.locator(likeSel).click()
        await poll(() => likeUiState(page, slug), (v) => v.pressed === 'true' && v.count === fmt(base + 1), 6000, '卡片再次点赞')
        await page.locator(likeSel).click()
        await poll(() => likeUiState(page, slug), (v) => v.pressed === 'false' && v.count === fmt(base), 6000, '卡片再次取消')
        // R9：UI 是乐观更新，等 /api/me 确认取消已落库后再刷新，避免刷新中断 in-flight POST 造成假失败（EX-17）。
        await poll(
          () => apiMe(page),
          (me) => !(me.likedSlugs || []).includes(slug) && me.counts?.[slug] === base,
          6000,
          '卡片再次取消 → /api/me 确认已取消且计数回基数',
        )
        await reloadPage(page, '/explore')
        await waitFilter(page, {}, { label: '二次切换后刷新' })
        ui = await poll(() => likeUiState(page, slug), (v) => v.pressed === 'false' && v.count === fmt(base), 6000, '二次切换后刷新仍为未喜欢')
        lj = readStateFile('likes.json')
        assertEqual((lj?.bySlug?.[slug] || []).length, 0, '二次切换后 likes.json bySlug[slug] 应为空')
        const persisted = readStateFile('likes.json')
        return { details: { slug, base, likedCount: base + 1, afterCancel: base, likesJson: persisted } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-14 下载：真实下载事件、文件名、计数持久化、按钮恢复                    */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-14', '下载：详情 #wdDownload 默认最高档（suggestedFilename=<slug>-<ratio>-<topkey>.webp、文件非空）→ /api/works/[slug].downloads 与 downloads.json +1 → 按钮从「正在准备下载…」恢复为「下载此壁纸」→ 再下一次累计 +2 → 关闭重开计数保持', async () => {
      const { page } = await openPage({ name: 'ex14-download' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        const w = model({})[1]
        const slug = w.slug
        const title = w.title
        const before = await apiWork(page, slug)
        assertEqual(before.status, 200, `GET /api/works/${slug} 状态码`)
        const base = before.body.downloads ?? 0
        const d0 = readStateFile('downloads.json')
        assertEqual((d0?.counts?.[slug] ?? 0) === base, true, `数据前提：downloads.json 计数(${d0?.counts?.[slug] ?? 0}) 应与 API(${base}) 一致`)

        await page.locator(`#gallery article.work-card[data-slug="${slug}"] a.work-open[data-open-work]`).click()
        let d = await poll(() => dialogState(page), (v) => v.open && v.title === title && v.imgComplete, 6000, `打开 ${slug} 详情`)
        assert(d.downloadText.includes('下载此壁纸'), `下载按钮初始文案应含「下载此壁纸」：${d.downloadText}`)

        const oneDownload = async (label) => {
          const evP = page.waitForEvent('download', { timeout: 10000 })
          await page.locator('#wdDownload').click()
          const dl = await evP
          const top = TOP_RES[w.device]
          assertEqual(
            dl.suggestedFilename(),
            `${slug}-${w.ratio.replace(':', 'x')}-${top.key}.webp`,
            `${label}: 下载 suggestedFilename`,
          )
          const fail = await dl.failure()
          assertEqual(fail, null, `${label}: 下载不应失败：${fail}`)
          const p = await dl.path()
          assert(!!p, `${label}: 下载应落盘临时文件`)
          const size = fs.statSync(p).size
          assert(size > 1000, `${label}: 下载文件应非空（实际 ${size} 字节）`)
          return { filename: dl.suggestedFilename(), size }
        }

        // 第 1 次下载
        const f1 = await oneDownload('第 1 次下载')
        let after = await poll(
          async () => (await apiWork(page, slug)).body,
          (b) => b.downloads === base + 1,
          5000,
          '第 1 次下载后 /api/works/[slug].downloads +1',
        )
        let dj = await poll(
          () => readStateFile('downloads.json'),
          (j) => j?.counts?.[slug] === base + 1,
          4000,
          '第 1 次下载后 downloads.json +1',
        )
        assertEqual(dj.counts[slug], base + 1, 'downloads.json counts[slug] 应为 +1')
        // 按钮恢复可点、文案恢复
        const dlBtn = await poll(
          () =>
            page.evaluate(() => {
              const el = document.querySelector('#wdDownload')
              if (!el) return null
              return { busy: el.getAttribute('aria-busy'), text: (el.textContent || '').replace(/\s+/g, ' ').trim(), disabled: el.disabled }
            }),
          (v) => v.busy === null && v.text.includes('下载此壁纸') && !v.disabled,
          4000,
          '下载完成后 #wdDownload 恢复「下载此壁纸」、aria-busy 清空且可再点',
        )
        assert(dlBtn.text.includes('下载此壁纸'), `下载完成后按钮文案应恢复「下载此壁纸」：${dlBtn.text}`)
        await shot(page, 'explore-24-download-after')

        // 第 2 次下载
        const f2 = await oneDownload('第 2 次下载')
        after = await poll(
          async () => (await apiWork(page, slug)).body,
          (b) => b.downloads === base + 2,
          5000,
          '第 2 次下载后 /api/works/[slug].downloads +2',
        )
        dj = await poll(
          () => readStateFile('downloads.json'),
          (j) => j?.counts?.[slug] === base + 2,
          4000,
          '第 2 次下载后 downloads.json +2',
        )
        assertEqual(dj.counts[slug], base + 2, 'downloads.json counts[slug] 应为 +2')

        // 关闭重开：计数保持
        await page.keyboard.press('Escape')
        await poll(() => dialogState(page), (v) => !v.open, 5000, '关闭下载详情')
        await page.locator(`#gallery article.work-card[data-slug="${slug}"] a.work-open[data-open-work]`).click()
        d = await poll(() => dialogState(page), (v) => v.open && v.title === title && v.imgComplete, 6000, '重开详情')
        const again = await apiWork(page, slug)
        assertEqual(again.body.downloads, base + 2, '重开后详情下载计数应保持 +2')
        assert(d.downloadText.includes('下载此壁纸'), '重开详情下载按钮应可用')
        await page.keyboard.press('Escape')
        await poll(() => dialogState(page), (v) => !v.open, 5000, '结束关闭详情')
        return { details: { slug, base, files: [f1, f2], downloads: base + 2, downloadsJson: readStateFile('downloads.json') } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-15 投稿：校验 / 成功 / 落盘 / 重置 / 蜜罐                              */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-15', '投稿：头部按钮打开→焦点 #submitName；空提交→「请先留下你的称呼。」+#submitName[aria-invalid=true]+焦点；缺邮箱→「请留下邮箱，方便我们回复你。」；非法邮箱→「邮箱看起来不太对，请检查一下。」；非法链接→ http(s) 提示；合法提交→201+「收到你的光。」+#submitDone 聚焦+submissions.json 新记录字段一致；关闭重开自动清空；蜜罐填写→仍显示成功但 201 id=discarded 且 submissions.json 不增', async () => {
      const { page } = await openPage({ name: 'ex15-submit' })
      try {
        await waitFilter(page, {}, { label: '初始' })
        const before = readStateFile('submissions.json')?.items ?? []
        const n0 = before.length
        const openSubmit = async (label) => {
          await page.locator('.site-header .submit-btn').click()
          const st = await poll(
            () => dialogState(page),
            (v) => v.submitOpen && v.htmlClass.includes('fg-scroll-locked'),
            5000,
            `${label}: 打开投稿弹层并加滚动锁`,
          )
          assertEqual(st.open, false, '投稿弹层打开时详情弹层不应同时打开')
          assert(st.htmlClass.includes('fg-scroll-locked'), '投稿弹层打开应锁定背景滚动')
          return st
        }
        const waitSubmit = (pred, timeout, label) => poll(async () => (await dialogState(page)).submit, pred, timeout, label)

        let d = await openSubmit('初始')
        assertEqual(d.dialogOpen, true, '应有 dialog[open]')
        let f = await poll(async () => (await dialogState(page)).submit.focused, (v) => v === 'submitName', 3000, '打开投稿弹层后 60ms 焦点到 #submitName')
        assertEqual(f, 'submitName', '打开投稿后焦点应在称呼输入框')
        const meta = await page.evaluate(() => {
          const el = document.querySelector('#submitDialog')
          const lb = el.getAttribute('aria-labelledby')
          const t = lb ? document.getElementById(lb) : null
          return { ariaModal: el.getAttribute('aria-modal'), labelledby: lb, labelText: t ? t.textContent.replace(/\s+/g, ' ').trim() : '' }
        })
        assertEqual(meta.ariaModal, 'true', '投稿弹层 aria-modal=true')
        assert(meta.labelText.length > 0, 'aria-labelledby 应指向有文字的标题')
        const checkErr = async (msg, field, label) => {
          const st = await waitSubmit((v) => v.errorVisible && v.error === msg, 5000, `${label}: 显示错误「${msg}」`)
          assertEqual(st.errorRole, 'alert', `${label}: #submitError role=alert`)
          assertEqual(st[`${field}Invalid`], 'true', `${label}: #submit${field[0].toUpperCase()}${field.slice(1)} aria-invalid=true`)
          const ff = await poll(() => focusState(page), (v) => v.id === `submit${field[0].toUpperCase()}${field.slice(1)}`, 3000, `${label}: 焦点到 invalid 字段`)
          assert(ff.inSubmitDialog, `${label}: invalid 字段焦点应在投稿弹层内`)
          return st
        }

        // 空提交
        await page.locator('#submitSubmit').click()
        let st = await checkErr('请先留下你的称呼。', 'name', '空提交')
        assertEqual(st.nameInvalid, 'true', '空提交时称呼 aria-invalid=true')
        assertEqual(st.introVisible, true, '错误态仍应显示表单 #submitIntro')
        assertEqual(st.successVisible, false, '错误态不应显示 #submitSuccess')
        assertEqual((readStateFile('submissions.json')?.items ?? []).length, n0, '本地校验失败不应产生投稿记录')
        await shot(page, 'explore-25-submit-error-empty')

        // 只填称呼 → 缺邮箱
        await page.locator('#submitName').fill('QA 测试员')
        st = await waitSubmit((v) => !v.errorVisible && v.nameInvalid === null, 3000, '输入称呼后清掉错误')
        await page.locator('#submitSubmit').click()
        st = await checkErr('请留下邮箱，方便我们回复你。', 'email', '缺邮箱')
        assertEqual(st.nameInvalid, null, '缺邮箱时称呼不应仍 aria-invalid')
        assertEqual(st.emailInvalid, 'true', '缺邮箱时 email aria-invalid=true')

        // 非法邮箱
        await page.locator('#submitEmail').fill('not-an-email')
        await waitSubmit((v) => !v.errorVisible && v.emailInvalid === null, 3000, '输入邮箱后清掉错误')
        await page.locator('#submitSubmit').click()
        st = await checkErr('邮箱看起来不太对，请检查一下。', 'email', '非法邮箱')
        assertEqual(st.emailInvalid, 'true', '非法邮箱时 email aria-invalid=true')

        // 非法链接
        await page.locator('#submitEmail').fill('qa@example.com')
        await waitSubmit((v) => !v.errorVisible && v.emailInvalid === null, 3000, '修正邮箱后清掉错误')
        await page.locator('#submitLink').fill('ftp://example.com/aurora')
        await page.locator('#submitSubmit').click()
        st = await checkErr('作品链接需要以 http:// 或 https:// 开头，且不超过 300 字。', 'link', '非法链接')
        assertEqual(st.linkInvalid, 'true', '非法链接时 link aria-invalid=true')
        assertEqual((readStateFile('submissions.json')?.items ?? []).length, n0, '三次本地校验失败都不应产生投稿记录')

        // 合法提交
        const payload = { name: 'QA 测试员', email: 'qa@example.com', link: 'https://example.com/aurora', note: '来自 QA 的测试投稿，请查收。' }
        await page.locator('#submitLink').fill(payload.link)
        await waitSubmit((v) => !v.errorVisible && v.linkInvalid === null, 3000, '修正链接后清掉错误')
        await page.locator('#submitNote').fill(payload.note)
        const respP = page.waitForResponse((r) => r.url().includes('/api/submissions') && r.request().method() === 'POST', { timeout: 8000 })
        await page.locator('#submitSubmit').click()
        const resp = await respP
        const rj = await resp.json().catch(() => null)
        assertEqual(resp.status(), 201, '合法投稿 POST /api/submissions 状态码')
        assertEqual(rj?.ok, true, '合法投稿响应 ok=true')
        assert(typeof rj?.id === 'string' && rj.id.length > 0, '合法投稿响应应有 id')
        st = await waitSubmit((v) => v.successVisible && v.successText.includes('收到你的光。') && !v.introVisible, 6000, '提交成功 → #submitSuccess 含「收到你的光。」')
        assertEqual(st.successRole, 'status', '成功态 #submitSuccess role=status（aria-live 通知）')
        await poll(async () => (await dialogState(page)).submit.focused, (v) => v === 'submitDone', 3000, '成功后焦点到 #submitDone')
        await shot(page, 'explore-26-submit-success')
        const items1 = await poll(
          () => readStateFile('submissions.json')?.items ?? [],
          (arr) => arr.length === n0 + 1,
          4000,
          'submissions.json 新增 1 条投稿',
        )
        assertEqual(items1.length, n0 + 1, 'submissions.json 条数应 +1')
        const rec = items1[items1.length - 1]
        assertEqual(rec.id, rj.id, 'submissions.json 最后一条 id 应与响应 id 一致')
        assertEqual(rec.name, payload.name, 'submissions.json 最后一条 name')
        assertEqual(rec.email, payload.email, 'submissions.json 最后一条 email')
        assertEqual(rec.link, payload.link, 'submissions.json 最后一条 link')
        assertEqual(rec.note, payload.note, 'submissions.json 最后一条 note')
        assert(typeof rec.createdAt === 'string' && !Number.isNaN(Date.parse(rec.createdAt)), 'submissions.json 最后一条应有合法 createdAt')
        assertEqual(JSON.stringify(items1.slice(0, n0)), JSON.stringify(before), '既有投稿记录不应被改动')

        // 关闭（#submitDone）→ 重开自动重置为空白
        await page.locator('#submitDone').click()
        await poll(() => dialogState(page), (v) => !v.submitOpen && !v.dialogOpen, 5000, '点 #submitDone 关闭投稿弹层')
        st = await openSubmit('提交成功后重开')
        st = await waitSubmit(
          (v) => v.name === '' && v.email === '' && v.link === '' && v.note === '' && v.website === '' && !v.successVisible && v.introVisible,
          4000,
          '关闭重开后表单应重置为空白（intro 可见、success 隐藏）',
        )
        assertEqual(st.name, '', '重开后 name 为空')
        assertEqual(st.email, '', '重开后 email 为空')
        assertEqual(st.link, '', '重开后 link 为空')
        assertEqual(st.note, '', '重开后 note 为空')
        assertEqual(st.website, '', '重开后 honeypot 为空')
        assertEqual(st.errorVisible, false, '重开后不应显示旧错误')
        await poll(async () => (await dialogState(page)).submit.focused, (v) => v === 'submitName', 3000, '重开后焦点回到 #submitName')

        // 蜜罐：填写 website → UI 仍显示成功，但服务端丢弃（id=discarded）、不落盘
        await page.locator('#submitName').fill('蜜罐测试')
        await page.locator('#submitEmail').fill('honeypot@example.com')
        await page.locator('#submitWebsite').fill('https://spam.example')
        const n1 = (readStateFile('submissions.json')?.items ?? []).length
        const hpP = page.waitForResponse((r) => r.url().includes('/api/submissions') && r.request().method() === 'POST', { timeout: 8000 })
        await page.locator('#submitSubmit').click()
        const hp = await hpP
        const hpj = await hp.json().catch(() => null)
        assertEqual(hp.status(), 201, '蜜罐投稿仍应返回 201')
        assertEqual(hpj?.id, 'discarded', '蜜罐投稿响应 id 应为 discarded')
        st = await waitSubmit((v) => v.successVisible && v.successText.includes('收到你的光。'), 6000, '蜜罐提交后 UI 仍显示成功（对机器人伪装）')
        await sleep(500)
        const items2 = readStateFile('submissions.json')?.items ?? []
        assertEqual(items2.length, n1, '蜜罐投稿不应写入 submissions.json')
        assertEqual(JSON.stringify(items2), JSON.stringify(items1), '蜜罐投稿不应改变既有记录')
        await page.locator('#submitDone').click()
        await poll(() => dialogState(page), (v) => !v.submitOpen, 5000, '关闭蜜罐成功态')
        return { details: { validation: ['请先留下你的称呼。', '请留下邮箱，方便我们回复你。', '邮箱看起来不太对，请检查一下。', 'http(s) 链接提示'], savedId: rj.id, savedRecord: rec, submissionsBefore: n0, afterValid: items1.length, afterHoneypot: items2.length, honeypot: { status: hp.status(), id: hpj?.id } } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-16 移动端菜单（390×844）：展开 / Esc / 锚点 / 搜一搜 / 投稿            */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-16', '手机 390 视口：点 #menuToggle → aria-expanded=true、#mobileNav 可见且 aria-controls=mobileNav；Esc 关闭且焦点回 #menuToggle；重开点「#gallery」菜单关闭并滚到画廊；重开点「搜一搜壁纸」→菜单关+滚到画廊+#searchInput 聚焦；重开点「投稿你的壁纸」→菜单关+投稿弹层打开+焦点 #submitName', async () => {
      const { page } = await openPage({ viewport: { width: 390, height: 844 }, name: 'ex16-mobile-menu' })
      try {
        await waitFilter(page, {}, { label: '390 初始' })
        const menuState = () =>
          page.evaluate(() => {
            const t = document.querySelector('#menuToggle')
            const n = document.querySelector('#mobileNav')
            if (!t || !n) return null
            const cs = getComputedStyle(n)
            const r = n.getBoundingClientRect()
            return {
              expanded: t.getAttribute('aria-expanded'),
              controls: t.getAttribute('aria-controls'),
              navHidden: n.hidden,
              navVisible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !n.hidden,
              bodyOverflow: getComputedStyle(document.body).overflow,
              toggleVisible: t.getBoundingClientRect().width > 0 && getComputedStyle(t).display !== 'none',
              scrollY: Math.round(scrollY),
            }
          })
        const galleryInView = () =>
          page.evaluate(() => {
            const r = document.getElementById('gallery').getBoundingClientRect()
            return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, sy: Math.round(scrollY) }
          })
        const n0 = await menuState()
        assert(n0 && n0.toggleVisible, '390 视口应显示 #menuToggle')
        assertEqual(n0.expanded, 'false', '初始 #menuToggle aria-expanded=false')
        assertEqual(n0.navHidden, true, '初始 #mobileNav 应 hidden')
        assertEqual(n0.controls, 'mobileNav', '#menuToggle aria-controls 应为 mobileNav')

        // 打开 → 检查
        await page.locator('#menuToggle').click()
        let ms = await poll(menuState, (v) => v.expanded === 'true' && v.navVisible && !v.navHidden, 4000, '点 #menuToggle → 菜单展开可见')
        assertEqual(ms.controls, 'mobileNav', '展开后 aria-controls')
        const links = await page.evaluate(() =>
          Array.from(document.querySelectorAll('#mobileNav a[href]')).map((a) => a.getAttribute('href')),
        )
        for (const h of ['#featured', '#categories', '#gallery', '#ranking', '#collections']) {
          assert(links.includes(h), `#mobileNav 应含导航链接 ${h}（实际 ${links.join(',')}）`)
        }
        await shot(page, 'explore-27-mobile-menu-open')

        // Esc 关闭 + 焦点回 toggle
        await page.keyboard.press('Escape')
        ms = await poll(menuState, (v) => v.expanded === 'false' && v.navHidden && !v.navVisible, 4000, 'Esc 关闭移动菜单')
        let f = await poll(() => focusState(page), (v) => v.id === 'menuToggle', 3000, 'Esc 关闭菜单后焦点回 #menuToggle')
        assertEqual(f.id, 'menuToggle', 'Esc 后焦点应在 #menuToggle')

        // 重开 → 点 #gallery 锚点 → 菜单关 + 滚到画廊
        await page.locator('#menuToggle').click()
        await poll(menuState, (v) => v.expanded === 'true' && v.navVisible, 4000, '重开菜单（锚点）')
        await page.locator('#mobileNav a[href="#gallery"]').first().click()
        await poll(menuState, (v) => v.expanded === 'false' && v.navHidden, 4000, '点 #gallery 导航项后菜单关闭')
        let gv = await poll(() => galleryInView(), (v) => v.top < v.vh * 0.75 && v.bottom > 80, 6000, '点 #gallery 导航项后滚到画廊')

        // 重开 → 搜一搜壁纸 → 菜单关 + 焦点 #searchInput + 画廊在视口
        await page.locator('#menuToggle').click()
        await poll(menuState, (v) => v.expanded === 'true' && v.navVisible, 4000, '重开菜单（搜一搜）')
        await page.locator('#mobileNav .mobile-search-btn').click()
        await poll(menuState, (v) => v.expanded === 'false' && v.navHidden, 4000, '点「搜一搜壁纸」后菜单关闭')
        f = await poll(() => focusState(page), (v) => v.id === 'searchInput', 4000, '点「搜一搜壁纸」后 #searchInput 聚焦')
        assertEqual(f.id, 'searchInput', '搜一搜后焦点应在 #searchInput')
        gv = await poll(() => galleryInView(), (v) => v.top < v.vh * 0.75 && v.bottom > 80, 6000, '搜一搜后滚到画廊')
        assertEqual(await page.evaluate(() => document.activeElement && document.activeElement.closest('#gallerySearch') !== null), true, '聚焦的 #searchInput 应位于 #gallerySearch 中')
        await shot(page, 'explore-28-mobile-search-focus')

        // 重开 → 投稿你的壁纸 → 菜单关 + 投稿弹层开 + 焦点 #submitName
        await page.locator('#menuToggle').click()
        await poll(menuState, (v) => v.expanded === 'true' && v.navVisible, 4000, '重开菜单（投稿）')
        await page.locator('#mobileNav .mobile-submit-btn').click()
        await poll(menuState, (v) => v.expanded === 'false' && v.navHidden, 4000, '点「投稿你的壁纸」后菜单关闭')
        let d = await poll(() => dialogState(page), (v) => v.submitOpen, 5000, '点「投稿你的壁纸」打开投稿弹层')
        assertEqual(d.open, false, '移动端投稿时详情弹层不应打开')
        f = await poll(async () => (await dialogState(page)).submit.focused, (v) => v === 'submitName', 3000, '移动端投稿弹层焦点到 #submitName')
        await shot(page, 'explore-29-mobile-submit-dialog')
        await page.locator('#submitClose').click()
        await poll(() => dialogState(page), (v) => !v.submitOpen && !v.dialogOpen, 5000, '关闭移动端投稿弹层')
        return { details: { menuLinks: links, afterAnchorScroll: gv, viewport: '390x844' } }
      } finally {
        await closeAllPages()
      }
    })

    /* ---------------------------------------------------------------------- */
    /* EX-17 全流程 console / pageerror / 网络失败汇总                            */
    /* ---------------------------------------------------------------------- */
    await s.check('EX-17', '稳定性：全流程所有页面（常规页面加载、筛选、加载更多、搜索、弹层、喜欢、下载、投稿、移动菜单）无 console error、无 pageerror、无失败请求、无 ≥400 响应（favicon 除外）', async () => {
      const rows = diary.map(({ name, diag }) => ({ name, ...meaningfulConsoleErrors(diag) }))
      const bad = rows.filter((r) => r.consoleErrors.length || r.pageErrors.length || r.failedRequests.length || r.badResponses.length)
      if (bad.length) {
        console.log('        [diagnostics violations]')
        for (const r of bad) console.log(`          - ${r.name}: ${JSON.stringify(r).slice(0, 1200)}`)
      }
      const total = { pages: rows.length, consoleErrors: 0, pageErrors: 0, failedRequests: 0, badResponses: 0 }
      for (const r of rows) {
        total.consoleErrors += r.consoleErrors.length
        total.pageErrors += r.pageErrors.length
        total.failedRequests += r.failedRequests.length
        total.badResponses += r.badResponses.length
      }
      assertEqual(total.consoleErrors, 0, `console error 总数应为 0（${JSON.stringify(bad.map((r) => ({ name: r.name, e: r.consoleErrors })).slice(0, 5))}）`)
      assertEqual(total.pageErrors, 0, `pageerror 总数应为 0（${JSON.stringify(bad.map((r) => ({ name: r.name, e: r.pageErrors })).slice(0, 5))}）`)
      assertEqual(total.failedRequests, 0, `失败请求总数应为 0（${JSON.stringify(bad.map((r) => ({ name: r.name, e: r.failedRequests })).slice(0, 5))}）`)
      assertEqual(total.badResponses, 0, `≥400 响应总数应为 0（${JSON.stringify(bad.map((r) => ({ name: r.name, e: r.badResponses })).slice(0, 5))}）`)
      return { details: { ...total, pageNames: rows.map((r) => r.name) } }
    })

    // __MORE_CHECKS__
  } finally {
    await closeAllPages()
  }

  return s.finish()
}
