// API contract suite (brief section 3). Pure HTTP; no browser.
import fs from 'node:fs'
import path from 'node:path'
import { Suite, assert, assertEqual, assertIncludes, CookieJar } from './lib/harness.mjs'

const loadJson = (root, rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'))

async function req(base, pathname, { method = 'GET', body, jar, headers = {} } = {}) {
  const h = { ...headers }
  if (body !== undefined) h['content-type'] = 'application/json'
  let res
  const init = { method, headers: h }
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body)
  if (jar) {
    const cookie = jar.header()
    if (cookie) h.cookie = cookie
    res = await fetch(base + pathname, init)
    jar.storeFrom(res)
  } else {
    res = await fetch(base + pathname, init)
  }
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
  return { status: res.status, headers: res.headers, json, text }
}

function expectErr(r, status, code, label) {
  assertEqual(r.status, status, `${label} status`)
  assert(r.json && typeof r.json === 'object', `${label}: error body is JSON (got ${String(r.text).slice(0, 200)})`)
  assert(r.json.error && typeof r.json.error === 'object', `${label}: body.error exists`)
  if (code) assertEqual(r.json.error.code, code, `${label} error.code`)
  assert(typeof r.json.error.message === 'string' && r.json.error.message.length > 0, `${label}: error.message non-empty`)
}

function hasChinese(s) {
  return /[\u4e00-\u9fff]/.test(String(s))
}

export async function runApiSuite({ base, dataDir, restart, root }) {
  const s = new Suite('api', 'API 契约（第 3 节）：works/me/like/download/submissions/持久化')
  const works = loadJson(root, 'data/fuguang/works.json')
  const site = loadJson(root, 'data/fuguang/site.json')
  const catName = Object.fromEntries(site.categories.map(c => [c.id, c.name]))
  const colorName = Object.fromEntries(site.colors.map(c => [c.id, c.name]))
  const styleName = Object.fromEntries(site.styles.map(c => [c.id, c.name]))
  const seedLikes = Object.fromEntries(works.map(w => [w.slug, w.likes]))
  const hay = w =>
    [w.title, w.sub, w.desc, w.author, ...w.tags, catName[w.category], ...w.colors.map(c => colorName[c]), ...w.styles.map(c => styleName[c])]
      .join(' ')
      .toLowerCase()
  const expected = pred => works.filter(pred).sort((a, b) => b.likes - a.likes).map(w => w.slug)
  // v0.3 参数化：馆藏数量随 works.json 增长（36→48），不再写死旧基线。
  const ALL = works.length
  const PHONE = works.filter(w => w.device === 'phone').length
  const DESKTOP = works.filter(w => w.device === 'desktop').length
  const LAST_PAGE = Math.ceil(ALL / 12)
  const MAX_LIMIT = 240 // 与 lib/fuguang/validation.ts MAX_LIMIT 对齐（R13：馆藏 110，上限 240；R9 时 96）
  // FUGUANG_DATA_DIR is the store root itself (files: likes.json, downloads.json, submissions.json, rate-limit.json).
  const dataFile = name => path.join(dataDir, name)
  const readDataFile = name => {
    try {
      return fs.readFileSync(dataFile(name), 'utf8')
    } catch {
      return null
    }
  }

  // ---- API-01 health ----
  await s.check('API-01', 'GET /api/health → 200 {ok:true,service:fuguang,version:v0.2,time:ISO}', async () => {
    const r = await req(base, '/api/health')
    assertEqual(r.status, 200, 'health status')
    assert(r.json && r.json.ok === true, 'ok:true')
    assertEqual(r.json.service, 'fuguang', 'service')
    assertEqual(r.json.version, 'v0.2', 'version')
    assert(!Number.isNaN(Date.parse(r.json.time)), `time is ISO date: ${r.json.time}`)
    assertIncludes(r.headers.get('content-type') || '', 'application/json', 'content-type')
    return { details: { time: r.json.time } }
  })

  // ---- API-02 default list ----
  let defaultItems = []
  await s.check('API-02', `GET /api/works 默认：${ALL} 条总数 / page=1 / limit=12 / 12 items / hasMore=true`, async () => {
    const r = await req(base, '/api/works')
    assertEqual(r.status, 200, 'status')
    assert(Array.isArray(r.json.items), 'items array')
    assertEqual(r.json.items.length, 12, 'items length')
    assertEqual(r.json.total, ALL, 'total')
    assertEqual(r.json.page, 1, 'page')
    assertEqual(r.json.limit, 12, 'limit')
    assertEqual(r.json.hasMore, true, 'hasMore')
    defaultItems = r.json.items
    const w = r.json.items[0]
    for (const k of ['slug', 'title', 'sub', 'category', 'device', 'ratio', 'res', 'likes', 'author', 'role', 'date', 'desc', 'tags', 'colors', 'styles', 'alt', 'image', 'thumb']) {
      assert(k in w, `item has field ${k}`)
    }
    return { details: { firstSlug: w.slug, total: r.json.total } }
  })

  // ---- API-03 hot order + effective likes ----
  await s.check('API-03', '默认 sort=hot：likes 非递增；items 与种子数据排序一致；likes 为有效值', async () => {
    const r = await req(base, `/api/works?limit=${ALL}`)
    assertEqual(r.status, 200, 'status')
    assertEqual(r.json.items.length, ALL, 'limit=ALL returns all')
    const likes = r.json.items.map(x => x.likes)
    for (let i = 1; i < likes.length; i++) assert(likes[i - 1] >= likes[i], `hot likes monotonic at ${i}: ${likes[i - 1]} < ${likes[i]}`)
    assertEqual(r.json.hasMore, false, 'hasMore false')
    assertEqual(r.json.items[0].slug, expected(() => true)[0], 'top hot slug')
    const expectedSet = new Set(expected(() => true))
    assertEqual(new Set(r.json.items.map(x => x.slug)).size, ALL, 'ALL unique slugs')
    for (const x of r.json.items) assert(expectedSet.has(x.slug), `unexpected slug ${x.slug}`)
    return { details: { top3: r.json.items.slice(0, 3).map(x => `${x.slug}:${x.likes}`), topLikes: likes[0] } }
  })

  // ---- API-04 device filters ----
  await s.check('API-04', 'device=phone → 20；device=desktop → 16；所有条目 device 命中', async () => {
    const phone = await req(base, `/api/works?device=phone&limit=${ALL}`)
    assertEqual(phone.status, 200, 'phone status')
    assertEqual(phone.json.total, PHONE, 'phone total')
    assertEqual(phone.json.items.length, PHONE, 'phone items')
    assert(phone.json.items.every(x => x.device === 'phone'), 'all phone')
    assertEqual(phone.json.hasMore, false, 'phone hasMore false')
    const desktop = await req(base, `/api/works?device=desktop&limit=${ALL}`)
    assertEqual(desktop.json.total, DESKTOP, 'desktop total')
    assert(desktop.json.items.every(x => x.device === 'desktop'), 'all desktop')
    return { details: { phone: phone.json.total, desktop: desktop.json.total } }
  })

  // ---- API-05 single-field filters ----
  await s.check('API-05', 'category/color/style 单筛选：count 与数据一致（category=guofeng 8 / red 19 / style=guofeng 13 / gold 21）', async () => {
    const cases = [
      ['category=guofeng', w => w.category === 'guofeng'],
      ['color=red', w => w.colors.includes('red')],
      ['style=guofeng', w => w.styles.includes('guofeng')],
      ['color=gold', w => w.colors.includes('gold')],
    ]
    const out = {}
    for (const [q, pred] of cases) {
      const r = await req(base, `/api/works?${q}&limit=${ALL}`)
      assertEqual(r.status, 200, `${q} status`)
      const exp = expected(pred)
      assertEqual(r.json.total, exp.length, `${q} total`)
      assertEqual(r.json.items.length, exp.length, `${q} items`)
      assertDeepSet(r.json.items.map(x => x.slug), exp, `${q} slugs`)
      out[q] = r.json.total
    }
    return { details: out }
  })

  // ---- API-06 stacked filters ----
  await s.check('API-06', '叠加 phone+guofeng+red → 6（精确 slug 集合与 likes 降序）', async () => {
    const q = `device=phone&category=guofeng&color=red&limit=${ALL}`
    const r = await req(base, `/api/works?${q}`)
    assertEqual(r.status, 200, 'status')
    const exp = expected(w => w.device === 'phone' && w.category === 'guofeng' && w.colors.includes('red'))
    assertEqual(r.json.total, exp.length, 'total')
    assertEqual(r.json.items.length, exp.length, 'items')
    assertEqual(r.json.items.map(x => x.slug).join(','), exp.join(','), 'slug order')
    return { details: { slugs: r.json.items.map(x => x.slug), likes: r.json.items.map(x => x.likes) } }
  })

  // ---- API-07 more stacked combos ----
  await s.check('API-07', '更多叠加组合与数据一致（4 组：phone+guofeng、phone+guofeng+style、desktop+cg、landscape+photo）', async () => {
    const combos = [
      ['device=phone&category=guofeng', w => w.device === 'phone' && w.category === 'guofeng'],
      ['device=phone&category=guofeng&style=guofeng', w => w.device === 'phone' && w.category === 'guofeng' && w.styles.includes('guofeng')],
      ['device=desktop&style=cg', w => w.device === 'desktop' && w.styles.includes('cg')],
      ['category=landscape&style=photo', w => w.category === 'landscape' && w.styles.includes('photo')],
    ]
    const out = {}
    for (const [q, pred] of combos) {
      const r = await req(base, `/api/works?${q}&limit=${ALL}`)
      assertEqual(r.status, 200, `${q} status`)
      const exp = expected(pred)
      assertEqual(r.json.total, exp.length, `${q} total`)
      assertDeepSet(r.json.items.map(x => x.slug), exp, `${q} slugs`)
      out[q] = { total: r.json.total }
    }
    return { details: out }
  })

  // ---- API-08 search ----
  await s.check('API-08', '搜索 q：极光=1、玄猫=1、留白=4、天空列车=1、国风=14、CG 大小写不敏感=14、trim 生效、中文名可搜', async () => {
    // v0.3 参数化：搜索命中数以 works.json 模型为准（新增 12 张会改变各词命中数）。
    const cases = ['极光', '玄猫', '留白', '天空列车', '国风', 'CG', 'cg', '中国红', ' 极光 ']
    const out = {}
    for (const q of cases) {
      const r = await req(base, `/api/works?q=${encodeURIComponent(q)}&limit=${ALL}`)
      assertEqual(r.status, 200, `q=${q} status`)
      const exp = works.filter(w => hay(w).includes(q.trim().toLowerCase())).map(w => w.slug)
      assertEqual(r.json.total, exp.length, `q=${q} total vs fixture`)
      assertDeepSet(r.json.items.map(x => x.slug), exp, `q=${q} slugs`)
      out[q] = r.json.total
    }
    assertEqual(out['CG'], out['cg'], 'CG case-insensitive')
    const combined = await req(base, '/api/works?q=' + encodeURIComponent('留白') + `&device=phone&limit=${ALL}`)
    const expCombined = works.filter(w => hay(w).includes('留白') && w.device === 'phone').map(w => w.slug)
    assertEqual(combined.json.total, expCombined.length, '留白+phone total')
    out['留白+phone'] = combined.json.total
    return { details: out }
  })

  // ---- API-09 pagination ----
  await s.check('API-09', '分页：逐页 12 条不重叠；尾页 hasMore=false；越界页空；全量无重复；limit=1 边界正确', async () => {
    const pages = []
    for (let page = 1; page <= LAST_PAGE; page++) pages.push(await req(base, `/api/works?page=${page}&limit=12`))
    for (let i = 0; i < pages.length; i++) {
      assertEqual(pages[i].status, 200, `p${i + 1} status`)
      const expectedLen = i === LAST_PAGE - 1 ? ALL - 12 * (LAST_PAGE - 1) : 12
      assertEqual(pages[i].json.items.length, expectedLen, `p${i + 1} len`)
      assertEqual(pages[i].json.hasMore, i < LAST_PAGE - 1, `p${i + 1} hasMore`)
    }
    const beyond = await req(base, `/api/works?page=${LAST_PAGE + 1}&limit=12`)
    assertEqual(beyond.json.items.length, 0, 'beyond last page empty')
    assertEqual(beyond.json.hasMore, false, 'beyond last page hasMore false')
    const all = pages.flatMap(p => p.json.items).map(x => x.slug)
    assertEqual(new Set(all).size, ALL, 'ALL unique across pages')
    const one = await req(base, '/api/works?limit=1&page=1')
    assertEqual(one.json.items.length, 1, 'limit=1 len')
    assertEqual(one.json.hasMore, true, 'limit=1 hasMore')
    const last = await req(base, `/api/works?limit=1&page=${ALL}`)
    assertEqual(last.json.items.length, 1, 'limit=1 last page len')
    assertEqual(last.json.hasMore, false, 'limit=1 last page hasMore false')
    const big = await req(base, `/api/works?limit=${ALL}`)
    assertEqual(big.json.items.length, ALL, 'limit=ALL len')
    assertEqual(big.json.limit, ALL, 'limit echo')
    return { details: { pageSizes: pages.map(p => p.json.items.length), lastPage: LAST_PAGE } }
  })

  // ---- API-10 sort new/old ----
  await s.check('API-10', 'sort=new 日期非递增；sort=old 日期非递减；首条来自正确日期集合', async () => {
    const n = await req(base, `/api/works?sort=new&limit=${ALL}`)
    assertEqual(n.status, 200, 'new status')
    const nd = n.json.items.map(x => x.date)
    for (let i = 1; i < nd.length; i++) assert(nd[i - 1] >= nd[i], `new dates descending at ${i}: ${nd[i - 1]} / ${nd[i]}`)
    const maxDate = [...works].map(w => w.date).sort().pop()
    assertEqual(nd[0], maxDate, 'new first date')
    assert(nd.slice(0, 3).every(d => d === maxDate), 'new top 3 from max date')
    const o = await req(base, `/api/works?sort=old&limit=${ALL}`)
    assertEqual(o.status, 200, 'old status')
    const od = o.json.items.map(x => x.date)
    for (let i = 1; i < od.length; i++) assert(od[i - 1] <= od[i], `old dates ascending at ${i}: ${od[i - 1]} / ${od[i]}`)
    const minDate = [...works].map(w => w.date).sort()[0]
    assertEqual(od[0], minDate, 'old first date')
    assertEqual(n.json.items.length, ALL, 'new returns ALL')
    assertEqual(o.json.items.length, ALL, 'old returns ALL')
    return { details: { newFirst5: n.json.items.slice(0, 5).map(x => `${x.slug}:${x.date}`), oldFirst3: o.json.items.slice(0, 3).map(x => `${x.slug}:${x.date}`) } }
  })

  // ---- API-11 invalid queries ----
  await s.check('API-11', '非法查询参数 → 400 INVALID_QUERY（device/category/color/style/sort/limit/page/q>60）', async () => {
    const bad = [
      '/api/works?device=tablet',
      '/api/works?category=nope',
      '/api/works?color=nope',
      '/api/works?style=nope',
      '/api/works?sort=random',
      '/api/works?limit=0',
      `/api/works?limit=${MAX_LIMIT + 1}`,
      '/api/works?limit=abc',
      '/api/works?page=0',
      '/api/works?page=-3',
      '/api/works?page=abc',
      '/api/works?q=' + encodeURIComponent('字'.repeat(61)),
    ]
    const results = []
    for (const u of bad) {
      const r = await req(base, u)
      expectErr(r, 400, 'INVALID_QUERY', u)
      results.push(`${u.replace(/q=.*/, 'q=<61chars>')}:${r.status}`)
    }
    // boundaries remain valid
    const ok60 = await req(base, '/api/works?q=' + encodeURIComponent('字'.repeat(60)))
    assertEqual(ok60.status, 200, 'q=60 chars is valid')
    const okMax = await req(base, `/api/works?limit=${MAX_LIMIT}`)
    assertEqual(okMax.status, 200, `limit=${MAX_LIMIT} valid`)
    const ok48 = await req(base, '/api/works?limit=48')
    assertEqual(ok48.status, 200, 'limit=48 still valid')
    return { details: { cases: results.length } }
  })

  // ---- API-12 detail ----
  await s.check('API-12', 'GET /api/works/[slug] → 200 {work,likes,downloads}；字段与种子数据一致', async () => {
    const r = await req(base, '/api/works/tianque-xuanyu')
    assertEqual(r.status, 200, 'status')
    const w = works.find(x => x.slug === 'tianque-xuanyu')
    assert(r.json.work && r.json.work.slug === 'tianque-xuanyu', 'work.slug')
    assertEqual(r.json.work.title, w.title, 'title')
    assertEqual(r.json.work.author, w.author, 'author')
    assertEqual(r.json.work.image, w.image, 'image')
    assertEqual(r.json.work.alt, w.alt, 'alt')
    assertEqual(r.json.likes, w.likes, 'likes (fresh data dir = seed)')
    assertEqual(r.json.work.likes, w.likes, 'work.likes matches likes')
    assert(typeof r.json.downloads === 'number' && r.json.downloads >= 0, 'downloads number')
    const r2 = await req(base, '/api/works/xuanmao-wangyue')
    assertEqual(r2.status, 200, 'second status')
    assertEqual(r2.json.work.device, 'phone', 'second device')
    return { details: { likes: r.json.likes, downloads: r.json.downloads } }
  })

  // ---- API-13 detail 404 ----
  await s.check('API-13', 'GET /api/works/nope → 404 NOT_FOUND（JSON 错误结构）', async () => {
    const r = await req(base, '/api/works/nope')
    expectErr(r, 404, 'NOT_FOUND', 'unknown slug')
    return {}
  })

  // ---- API-14 /api/me ----
  let jar = new CookieJar()
  await s.check('API-14', `/api/me 首次发 fg_vid cookie（HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000; 非 Secure）；counts 含 ${ALL} slug 且=种子`, async () => {
    const r = await req(base, '/api/me', { jar })
    assertEqual(r.status, 200, 'status')
    const setCookie = r.headers.getSetCookie ? r.headers.getSetCookie() : []
    const raw = setCookie.find(c => c.startsWith('fg_vid='))
    assert(!!raw, `Set-Cookie fg_vid present (got ${JSON.stringify(setCookie)})`)
    const lower = raw.toLowerCase()
    assertIncludes(lower, 'httponly', 'HttpOnly')
    assert(/samesite=lax/i.test(raw), 'SameSite=Lax')
    assert(/path=\//i.test(raw), 'Path=/')
    assert(/max-age=31536000/i.test(raw), 'Max-Age=31536000')
    assert(!/;\s*secure/i.test(raw), 'must not be Secure on local http')
    const m = raw.match(/^fg_vid=([^;]+)/)
    assert(m && m[1].length >= 16, 'visitor id value non-trivial')
    assert(Array.isArray(r.json.likedSlugs) && r.json.likedSlugs.length === 0, 'likedSlugs []')
    assert(r.json.counts && typeof r.json.counts === 'object', 'counts object')
    assertEqual(Object.keys(r.json.counts).length, ALL, 'counts has ALL keys')
    for (const w of works) assertEqual(r.json.counts[w.slug], w.likes, `counts[${w.slug}] seed`)
    // second call with cookie: same visitor, no fresh cookies needed
    const r2 = await req(base, '/api/me', { jar })
    assertEqual(r2.status, 200, 'second status')
    assertEqual(r2.json.likedSlugs.length, 0, 'second likedSlugs []')
    assert(r2.headers.getSetCookie().length === 0, 'does not re-issue cookie when present')
    return { details: { setCookie: raw.replace(/=[^;]+/, '=<redacted>') } }
  })

  // ---- API-15 like add ----
  const likeSlug = 'xinghuan-zhihai'
  await s.check('API-15', `喜欢：POST like {like:true} → {slug,liked:true,likes=seed+1}；重复点击幂等；/api/me 与详情同步`, async () => {
    const seed = seedLikes[likeSlug]
    const r = await req(base, `/api/works/${likeSlug}/like`, { method: 'POST', body: { like: true }, jar })
    assertEqual(r.status, 200, 'like status')
    assertEqual(r.json.slug, likeSlug, 'slug')
    assertEqual(r.json.liked, true, 'liked')
    assertEqual(r.json.likes, seed + 1, 'likes = seed+1')
    const again = await req(base, `/api/works/${likeSlug}/like`, { method: 'POST', body: { like: true }, jar })
    assertEqual(again.status, 200, 'repeat status')
    assertEqual(again.json.likes, seed + 1, 'repeat like idempotent (still seed+1)')
    const me = await req(base, '/api/me', { jar })
    assert(me.json.likedSlugs.includes(likeSlug), 'me.likedSlugs includes slug')
    assertEqual(me.json.counts[likeSlug], seed + 1, 'me.counts updated')
    const detail = await req(base, `/api/works/${likeSlug}`)
    assertEqual(detail.json.likes, seed + 1, 'detail.likes updated')
    assertEqual(detail.json.work.likes, seed + 1, 'detail.work.likes updated')
    return { details: { slug: likeSlug, seed, after: seed + 1 } }
  })

  // ---- API-16 like invalid ----
  await s.check('API-16', 'like 非法 body（缺 like / 字符串 / 非 JSON）→ 400 INVALID_BODY；未知 slug → 404', async () => {
    const cases = [{}, { like: 'true' }, { like: 1 }, { like: null }]
    for (const b of cases) {
      const r = await req(base, `/api/works/${likeSlug}/like`, { method: 'POST', body: b, jar })
      expectErr(r, 400, 'INVALID_BODY', `like body ${JSON.stringify(b)}`)
    }
    const raw = await req(base, `/api/works/${likeSlug}/like`, { method: 'POST', body: '{not json', jar, headers: { 'content-type': 'application/json' } })
    expectErr(raw, 400, 'INVALID_BODY', 'malformed JSON')
    const unknown = await req(base, '/api/works/nope/like', { method: 'POST', body: { like: true }, jar })
    expectErr(unknown, 404, 'NOT_FOUND', 'unknown slug like')
    // invalid body must not have altered state
    const me = await req(base, '/api/me', { jar })
    assertEqual(me.json.counts[likeSlug], seedLikes[likeSlug] + 1, 'state unchanged after invalid bodies')
    return {}
  })

  // ---- API-17 like remove + visitor isolation ----
  await s.check('API-17', '取消喜欢幂等回到种子；另一访客独立计数与隔离；取消不影响他人', async () => {
    const seed = seedLikes[likeSlug]
    const r = await req(base, `/api/works/${likeSlug}/like`, { method: 'POST', body: { like: false }, jar })
    assertEqual(r.status, 200, 'remove status')
    assertEqual(r.json.liked, false, 'liked false')
    assertEqual(r.json.likes, seed, 'likes back to seed')
    const r2 = await req(base, `/api/works/${likeSlug}/like`, { method: 'POST', body: { like: false }, jar })
    assertEqual(r2.json.likes, seed, 'repeat remove idempotent')
    const me = await req(base, '/api/me', { jar })
    assert(!me.json.likedSlugs.includes(likeSlug), 'not in likedSlugs')
    assertEqual(me.json.counts[likeSlug], seed, 'counts back to seed')

    const jarB = new CookieJar()
    const meB0 = await req(base, '/api/me', { jar: jarB })
    assertEqual(meB0.json.likedSlugs.length, 0, 'visitor B starts clean')
    const likeB = await req(base, `/api/works/${likeSlug}/like`, { method: 'POST', body: { like: true }, jar: jarB })
    assertEqual(likeB.json.likes, seed + 1, 'B like => seed+1')
    const meA = await req(base, '/api/me', { jar })
    assert(!meA.json.likedSlugs.includes(likeSlug), 'A not liked')
    assertEqual(meA.json.counts[likeSlug], seed + 1, 'A sees shared effective count seed+1')
    const unlikeB = await req(base, `/api/works/${likeSlug}/like`, { method: 'POST', body: { like: false }, jar: jarB })
    assertEqual(unlikeB.json.likes, seed, 'B unlike => seed')
    const meA2 = await req(base, '/api/me', { jar })
    assertEqual(meA2.json.counts[likeSlug], seed, 'A sees seed again')
    return { details: { seed } }
  })

  // ---- API-18 download ----
  let downloadCountAfter = null
  await s.check('API-18', '下载：POST /api/works/[slug]/download → 200 {url==image,filename,width,height,downloads+1}；再次 +1；未知 404', async () => {
    const slug = 'tianque-xuanyu'
    const w = works.find(x => x.slug === slug)
    const before = (await req(base, `/api/works/${slug}`)).json.downloads
    const r = await req(base, `/api/works/${slug}/download`, { method: 'POST' })
    assertEqual(r.status, 200, 'download status')
    assertEqual(r.json.url, w.image, 'url == work.image')
    assert(typeof r.json.filename === 'string' && /\.webp$/i.test(r.json.filename), `filename webp: ${r.json.filename}`)
    assertIncludes(r.json.filename, slug, 'filename contains slug')
    assertEqual(r.json.width, 1920, 'width')
    assertEqual(r.json.height, 1080, 'height')
    assertEqual(r.json.downloads, before + 1, 'downloads increment')
    const after = (await req(base, `/api/works/${slug}`)).json.downloads
    assertEqual(after, before + 1, 'detail reflects increment')
    const r2 = await req(base, `/api/works/${slug}/download`, { method: 'POST' })
    assertEqual(r2.json.downloads, before + 2, 'second download +1 again')
    downloadCountAfter = before + 2
    // phone dimensions
    const ph = works.find(x => x.slug === 'xuanmao-wangyue')
    const pr = await req(base, '/api/works/xuanmao-wangyue/download', { method: 'POST' })
    assertEqual(pr.status, 200, 'phone download status')
    assertEqual(pr.json.width, 1080, 'phone width')
    assertEqual(pr.json.height, 1920, 'phone height')
    const unknown = await req(base, '/api/works/nope/download', { method: 'POST' })
    expectErr(unknown, 404, 'NOT_FOUND', 'unknown download')
    return { details: { slug, before, after: downloadCountAfter } }
  })

  // ---- API-19 submission validation ----
  await s.check('API-19', '投稿校验：name 空/41 字、email 非法、link 非 http、note 1001 字 → 400 且 error.fields 含逐字段中文提示，不落盘', async () => {
    const cases = [
      [{ name: '', email: 'qa@example.com' }, 'name'],
      [{ name: '字'.repeat(41), email: 'qa@example.com' }, 'name'],
      [{ name: 'QA', email: 'not-an-email' }, 'email'],
      [{ name: 'QA', email: 'a'.repeat(110) + '@example.com' }, 'email'],
      [{ name: 'QA', email: 'qa@example.com', link: 'ftp://example.com/x' }, 'link'],
      [{ name: 'QA', email: 'qa@example.com', link: 'javascript:alert(1)' }, 'link'],
      [{ name: 'QA', email: 'qa@example.com', note: '字'.repeat(1001) }, 'note'],
    ]
    const before = readDataFile('submissions.json')
    let ipN = 0
    for (const [body, field] of cases) {
      // Every non-honeypot attempt counts toward the per-IP rate limit; isolate each case by XFF.
      const r = await req(base, '/api/submissions', { method: 'POST', body, headers: { 'x-forwarded-for': `203.0.113.${10 + ipN++}` } })
      assertEqual(r.status, 400, `submission ${field} status`)
      assert(r.json && r.json.error && r.json.error.fields, `error.fields present for ${field}: ${r.text.slice(0, 200)}`)
      const msg = r.json.error.fields[field]
      assert(typeof msg === 'string' && msg.length > 0, `fields.${field} message exists: ${JSON.stringify(r.json.error.fields)}`)
      assert(hasChinese(msg), `fields.${field} message is Chinese: ${msg}`)
      assert(typeof r.json.error.message === 'string' && r.json.error.message.length > 0, 'top-level error.message')
    }
    const after = readDataFile('submissions.json')
    assertEqual(after, before, 'invalid submissions do not write store')
    return { details: { cases: cases.length } }
  })

  // ---- API-20 honeypot ----
  await s.check('API-20', '蜜罐：website 非空 → 201 {ok:true,id:"discarded"} 且不落盘；响应不含投稿邮箱', async () => {
    const before = readDataFile('submissions.json')
    const email = 'honeypot-qa@example.com'
    const r = await req(base, '/api/submissions', {
      method: 'POST',
      body: { name: 'Spam Bot', email, link: 'https://spam.example/x', note: 'honeypot-marker-9f2', website: 'https://spam.example' },
      headers: { 'x-forwarded-for': '203.0.113.50' },
    })
    assertEqual(r.status, 201, 'honeypot status')
    assertEqual(r.json.ok, true, 'ok true')
    assertEqual(r.json.id, 'discarded', 'id discarded')
    assert(!r.text.includes(email), 'response does not echo email')
    const after = readDataFile('submissions.json')
    assertEqual(after, before, 'honeypot not persisted')
    assert(!String(after || '').includes('honeypot-marker-9f2'), 'honeypot note absent from store')
    return {}
  })

  // ---- API-21 submission success ----
  let submissionEmail = null
  await s.check('API-21', '投稿成功：合法 → 201 {ok:true,id}；落盘 submissions.json；响应不回显邮箱；无投稿列表泄露', async () => {
    const before = readDataFile('submissions.json')
    submissionEmail = `qa-api-${Date.now()}@example.com`
    const payload = { name: 'QA 投稿', email: submissionEmail, link: 'https://example.com/work/qa', note: '来自 QA 自动化测试的投稿。' }
    const r = await req(base, '/api/submissions', { method: 'POST', body: payload, headers: { 'x-forwarded-for': '203.0.113.60' } })
    assertEqual(r.status, 201, 'status')
    assertEqual(r.json.ok, true, 'ok')
    assert(typeof r.json.id === 'string' && r.json.id.length > 0 && r.json.id !== 'discarded', `id: ${r.json.id}`)
    assert(!r.text.includes(submissionEmail), 'response does not echo email')
    assert(!r.text.includes('QA 投稿'), 'response does not echo name')
    const after = readDataFile('submissions.json')
    assert(after && after !== before, 'submissions.json changed')
    assertIncludes(after, submissionEmail, 'store contains email')
    assertIncludes(after, 'QA 投稿', 'store contains name')
    // Must not expose stored submissions over any GET route.
    for (const u of ['/api/submissions', '/api/submissions?all=1']) {
      const g = await req(base, u)
      assert(!(g.status === 200 && g.text.includes('@')), `GET ${u} must not expose submissions (status ${g.status})`)
    }
    return { details: { id: r.json.id, storeBytes: after.length } }
  })

  // ---- API-23 rate limit (5 non-honeypot attempts / minute / IP) ----
  const RATE_IP = '203.0.113.201'
  await s.check('API-23', '投稿限流：同 IP 第 6 次/分钟 → 429 RATE_LIMITED + Retry-After；不落盘；换 IP 不受影响', async () => {
    const statuses = []
    const marker = `qa-rate-${Date.now()}`
    for (let i = 0; i < 5; i++) {
      const r = await req(base, '/api/submissions', {
        method: 'POST',
        body: { name: `QA 限流${i}`, email: `${marker}-${i}@example.com`, note: 'rate test' },
        headers: { 'x-forwarded-for': RATE_IP },
      })
      statuses.push(r.status)
      assertEqual(r.status, 201, `rate attempt ${i + 1} should be 201`)
    }
    const blocked = await req(base, '/api/submissions', {
      method: 'POST',
      body: { name: 'QA 限流-6', email: `${marker}-6@example.com`, note: 'rate test blocked' },
      headers: { 'x-forwarded-for': RATE_IP },
    })
    assertEqual(blocked.status, 429, '6th attempt status')
    expectErr(blocked, 429, 'RATE_LIMITED', 'rate limited')
    const retryAfter = blocked.headers.get('retry-after')
    assert(retryAfter && Number(retryAfter) > 0, `Retry-After positive: ${retryAfter}`)
    const store = String(readDataFile('submissions.json') || '')
    assert(!store.includes(`${marker}-6@`), 'blocked submission not persisted')
    assert(store.includes(`${marker}-0@`), 'first submission persisted')
    const otherIp = await req(base, '/api/submissions', {
      method: 'POST',
      body: { name: 'QA 其他 IP', email: `${marker}-other@example.com` },
      headers: { 'x-forwarded-for': '203.0.113.202' },
    })
    assertEqual(otherIp.status, 201, 'another IP is not rate-limited')
    return { details: { statuses, blocked: blocked.status, retryAfter } }
  })

  // ---- API-22 persistence across restart ----
  await s.check('API-22', '持久化：重启服务后 likes/downloads/submissions 仍在；限流计数也保持', async () => {
    assert(typeof restart === 'function', 'restart helper available')
    const jarC = new CookieJar()
    await req(base, '/api/me', { jar: jarC })
    const persistSlug = 'legacy-chixia'
    const seed = seedLikes[persistSlug]
    const lk = await req(base, `/api/works/${persistSlug}/like`, { method: 'POST', body: { like: true }, jar: jarC })
    assertEqual(lk.status, 200, 'persist like status')
    assertEqual(lk.json.likes, seed + 1, 'persist like count')
    await restart()
    const me = await req(base, '/api/me', { jar: jarC })
    assertEqual(me.status, 200, 'me after restart')
    assert(me.json.likedSlugs.includes(persistSlug), 'likedSlugs survives restart')
    assertEqual(me.json.counts[persistSlug], seed + 1, 'counts survive restart')
    const det = await req(base, '/api/works/tianque-xuanyu')
    assertEqual(det.json.downloads, downloadCountAfter, 'downloads survive restart')
    assertIncludes(String(readDataFile('submissions.json') || ''), submissionEmail, 'submissions survive restart')
    const stillBlocked = await req(base, '/api/submissions', {
      method: 'POST',
      body: { name: 'QA 限流-重启后', email: `after-restart-${Date.now()}@example.com` },
      headers: { 'x-forwarded-for': RATE_IP },
    })
    assertEqual(stillBlocked.status, 429, 'rate limit survives restart (platform report: persisted in rate-limit.json)')
    return { details: { persistSlug, likes: seed + 1, downloads: downloadCountAfter, rateLimitAfterRestart: stillBlocked.status } }
  })

  return s.finish()
}

function assertDeepSet(actual, expected, label) {
  const a = [...actual].sort()
  const b = [...expected].sort()
  assertEqual(a.join(','), b.join(','), `${label} set`)
}
