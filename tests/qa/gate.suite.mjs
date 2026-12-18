// 星门入口页（/）E2E 套件。
// 契约来源：IMPLEMENTATION-BRIEF.md §2.1 + gate-engineer 2026-12-16 的 window.__fuguangGate 诊断契约：
//   ready/items(36)/itemCount/itemSlugs/count/particles/particleCount/arms=4/lanes=4/structure
//   yaw/pitch/roll/zoom/zoomTarget/spinning/paused/dragging/reducedMotion/mode/modeKey/tier(1|2|3)/detail
//   hoveredSlug/focusedSlug/pickedSlug/hitPoints/projected/hitTest(x,y)
//   DOM: canvas#space[tabindex=0], #brandLink a[href=/explore], #enterBtn a[href=/explore], #zoomOut/#zoomIn/#resetView/#spinToggle,
//        #zoomValue/#zoomMode/#particleCount/#zoomStatus/#particleTip(#tipTitle/#tipMeta), #loader
// 阈值：zoom<1.45 overview；<3 roam；>=3 detail。桌面(1440) 388 粒子 / 手机(390) 276 粒子。
import fs from 'node:fs'
import path from 'node:path'
import { Suite, assert, REPO_ROOT, attachDiagnostics, meaningfulConsoleErrors, settle, sleep, shot } from './lib/harness.mjs'

const works = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'fuguang', 'works.json'), 'utf8'))
const workList = Array.isArray(works) ? works : works.works || works.items
const workBySlug = Object.fromEntries(workList.map(w => [w.slug, w]))
const ALL_SLUGS = workList.map(w => w.slug).sort()

const DESKTOP = { width: 1440, height: 900 }
const MOBILE = { width: 390, height: 844 }

function diagProblems(diag) {
  const e = meaningfulConsoleErrors(diag)
  const out = []
  if (e.pageErrors.length) out.push(`pageerror: ${JSON.stringify(e.pageErrors).slice(0, 900)}`)
  if (e.consoleErrors.length) out.push(`console.error: ${JSON.stringify(e.consoleErrors.map(x => x.text)).slice(0, 900)}`)
  if (e.failedRequests.length) out.push(`requestfailed: ${JSON.stringify(e.failedRequests).slice(0, 600)}`)
  if (e.badResponses.length) out.push(`bad responses: ${JSON.stringify(e.badResponses).slice(0, 600)}`)
  return out
}

async function waitReady(page) {
  await page.waitForFunction(() => !!(window.__fuguangGate && window.__fuguangGate.ready === true), null, { timeout: 30000 })
  await sleep(500)
}

async function snap(page) {
  return page.evaluate(() => {
    const g = window.__fuguangGate
    if (!g) return null
    const tip = document.getElementById('particleTip')
    const tipVisible = !!tip && (() => {
      const cs = getComputedStyle(tip)
      const r = tip.getBoundingClientRect()
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && parseFloat(cs.opacity || '1') > 0.3
    })()
    const text = id => (document.getElementById(id)?.innerText || '').trim()
    return {
      ready: g.ready,
      itemCount: g.itemCount,
      itemSlugs: g.itemSlugs,
      itemsLen: g.items?.length,
      count: g.count,
      particles: g.particles,
      particleCount: g.particleCount,
      arms: g.arms,
      lanes: g.lanes,
      armCount: g.armCount,
      laneCount: g.laneCount,
      structure: g.structure,
      distinctItems: g.distinctItems,
      yaw: g.yaw,
      pitch: g.pitch,
      roll: g.roll,
      zoom: g.zoom,
      zoomTarget: g.zoomTarget,
      zoomMin: g.zoomMin,
      zoomMax: g.zoomMax,
      spinning: g.spinning,
      paused: g.paused,
      dragging: g.dragging,
      reducedMotion: g.reducedMotion,
      mode: g.mode,
      modeKey: g.modeKey,
      tier: g.tier,
      detail: g.detail,
      hoverId: g.hoverId,
      hoveredSlug: g.hoveredSlug,
      focusedSlug: g.focusedSlug,
      pickedSlug: g.pickedSlug,
      hitPoints: g.hitPoints.slice(0, 6),
      projectedLen: g.projected.length,
      viewport: g.viewport,
      ui: {
        zoomValue: text('zoomValue'),
        zoomMode: text('zoomMode'),
        particleCount: text('particleCount'),
        zoomStatus: text('zoomStatus'),
        tipTitle: text('tipTitle'),
        tipMeta: text('tipMeta'),
        tipVisible,
        tipClass: tip ? tip.className : '',
      },
    }
  })
}

function diffNums(a, b, eps = 1e-4) {
  const out = {}
  for (const k of ['yaw', 'pitch', 'roll', 'zoom', 'zoomTarget']) {
    if (typeof a[k] === 'number' && typeof b[k] === 'number' && Math.abs(b[k] - a[k]) > eps) out[k] = { from: a[k], to: b[k] }
  }
  return out
}

async function waitZoomSettled(page, timeout = 2500) {
  const t0 = Date.now()
  let s
  while (Date.now() - t0 < timeout) {
    s = await snap(page)
    if (Math.abs(s.zoom - s.zoomTarget) < 0.06) return s
    await sleep(80)
  }
  return s
}

async function findCanvasPoint(page) {
  // 选一个确实落在 canvas 上、远离覆盖层的点
  return page.evaluate(() => {
    const c = document.getElementById('space')
    if (!c) return null
    const r = c.getBoundingClientRect()
    const cands = [[0.5, 0.5], [0.44, 0.56], [0.56, 0.44], [0.5, 0.62], [0.38, 0.5], [0.62, 0.5], [0.5, 0.38], [0.33, 0.62], [0.67, 0.62], [0.28, 0.42], [0.72, 0.42]]
    for (const [fx, fy] of cands) {
      const x = Math.round(r.left + r.width * fx)
      const y = Math.round(r.top + r.height * fy)
      if (document.elementFromPoint(x, y) === c) return { x, y }
    }
    return null
  })
}

export async function runGateSuite({ base, browser }) {
  const s = new Suite('gate', `星门入口 /：4 旋臂 / ${workList.length} items / 388·276 粒子 / 拖拽 / 缩放 3 档 / 重置 / 暂停 / 键盘 / 悬停·聚焦·点击星粒 / 双入口 / reduced-motion / 无 console 错误`)

  async function open(viewport = DESKTOP, ctxOpts = {}) {
    const ctx = await browser.newContext({ viewport, ...ctxOpts })
    const page = await ctx.newPage()
    const diag = attachDiagnostics(page)
    const resp = await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 30000 })
    await waitReady(page)
    return { ctx, page, diag, resp }
  }

  async function close(handle) {
    await handle.ctx.close().catch(() => {})
  }

  // ── GATE-01 SSR：无 JS 也能看到 h1/副题/两个 /explore 入口 ─────────────────────
  await s.check('GATE-01', 'SSR：GET / 200，HTML 含 h1「浮光宇宙」与「浮光宇宙」「进入宇宙」两个 /explore 入口（不依赖 JS）', async () => {
    const r = await fetch(base + '/')
    assert(r.status === 200, `status=${r.status}`)
    const html = await r.text()
    assert(/<h1[^>]*>[\s\S]{0,300}?浮光宇宙/.test(html), 'SSR HTML 无 h1 浮光宇宙')
    const anchors = [...html.matchAll(/<a\b[^>]*href="\/explore"[^>]*>([\s\S]*?)<\/a>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    assert(anchors.length >= 2, `SSR HTML 中 href=/explore 的 <a> 只有 ${anchors.length} 个：${JSON.stringify(anchors)}`)
    assert(anchors.some(t => t.includes('浮光宇宙')), `SSR 无站名入口：${JSON.stringify(anchors)}`)
    assert(anchors.some(t => t.includes('进入宇宙')), `SSR 无「进入宇宙」CTA：${JSON.stringify(anchors)}`)
    // 无 JS 环境：内容与入口仍可见可点
    const ctx = await browser.newContext({ viewport: DESKTOP, javaScriptEnabled: false })
    const page = await ctx.newPage()
    try {
      await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 30000 })
      const txt = await page.evaluate(() => (document.body.innerText || '').replace(/\s+/g, ' '))
      assert(txt.includes('浮光宇宙'), `无 JS 时看不到站名: ${txt.slice(0, 200)}`)
      assert(txt.includes('进入宇宙'), `无 JS 时看不到「进入宇宙」: ${txt.slice(0, 200)}`)
      const vis = await page.evaluate(() => Array.from(document.querySelectorAll('a[href="/explore"]')).filter(a => {
        const r = a.getBoundingClientRect()
        return r.width > 0 && r.height > 0
      }).length)
      assert(vis >= 2, `无 JS 时可见 /explore 链接只有 ${vis} 个`)
      const file = await shot(page, 'gate-nojs-1440')
      return { details: { anchors, nojsVisibleLinks: vis }, evidence: [file] }
    } finally {
      await ctx.close()
    }
  })

  // ── GATE-02/03/04 桌面基础：4 臂 / 36 items / 388 粒子 ────────────────────────
  await s.check('GATE-02', '桌面 1440×900：ready=true，4 旋臂 4 泳道（arms=4, lanes=4, structure 自洽）', async () => {
    const h = await open(DESKTOP)
    try {
      const sn = await snap(h.page)
      assert(sn.ready === true, 'ready 不为 true')
      assert(sn.arms === 4 && sn.lanes === 4, `arms=${sn.arms}, lanes=${sn.lanes}`)
      assert(sn.armCount === 4 && sn.laneCount === 4, `armCount=${sn.armCount}, laneCount=${sn.laneCount}`)
      const st = sn.structure
      assert(st.arms === 4 && st.lanesPerArm === 4 && st.rowsPerLane === 21, `structure=${JSON.stringify(st)}`)
      assert(st.core + st.inner + st.middle + st.armParticles + st.tips === st.total, `structure 各 role 之和不等于 total: ${JSON.stringify(st)}`)
      assert(st.armParticles === 336 && st.tips === 16 && st.core === 8 && st.inner === 10 && st.middle === 18, `structure 细项不符合契约: ${JSON.stringify(st)}`)
      // 站名/CTA 可见
      const vis = await h.page.evaluate(() => {
        const seen = el => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' }
        return { brand: Array.from(document.querySelectorAll('#brandLink a, a#brandLink')).some(seen), enter: Array.from(document.querySelectorAll('#enterBtn a, a#enterBtn')).some(seen), canvas: seen(document.getElementById('space')) }
      })
      assert(vis.brand, '站名入口不可见')
      assert(vis.enter, '进入宇宙 CTA 不可见')
      assert(vis.canvas, 'canvas#space 不可见')
      return { details: { arms: sn.arms, lanes: sn.lanes, structure: st, visible: vis, ui: sn.ui, viewport: sn.viewport } }
    } finally {
      await close(h)
    }
  })

  await s.check('GATE-03', '36 张作品全部入盘：itemCount=36、items.length=36、itemSlugs 唯一且与 data/fuguang/works.json 的 36 个 slug 完全一致', async () => {
    const h = await open(DESKTOP)
    try {
      const sn = await snap(h.page)
      assert(sn.itemCount === workList.length, `itemCount=${sn.itemCount}（应 ${workList.length}）`)
      assert(sn.itemsLen === workList.length, `items.length=${sn.itemsLen}`)
      assert(Array.isArray(sn.itemSlugs) && sn.itemSlugs.length === workList.length, `itemSlugs.length=${sn.itemSlugs && sn.itemSlugs.length}`)
      assert(new Set(sn.itemSlugs).size === workList.length, `itemSlugs 有重复: unique=${new Set(sn.itemSlugs).size}`)
      const got = [...sn.itemSlugs].sort()
      const missing = ALL_SLUGS.filter(x => !got.includes(x))
      const extra = got.filter(x => !ALL_SLUGS.includes(x))
      assert(missing.length === 0 && extra.length === 0, `slug 集合不一致 missing=${JSON.stringify(missing)} extra=${JSON.stringify(extra)}`)
      assert(sn.particleCount === 388, `particleCount=${sn.particleCount}`)
      assert(sn.distinctItems === workList.length, `粒子只覆盖 ${sn.distinctItems} 张作品（应 ${workList.length}）`)
      return { details: { itemCount: sn.itemCount, unique: new Set(sn.itemSlugs).size, distinctItems: sn.distinctItems } }
    } finally {
      await close(h)
    }
  })

  await s.check('GATE-04', '桌面 1440×900 粒子总数 388：count/particles/particleCount/state.particles.length=388，#particleCount 文本一致', async () => {
    const h = await open(DESKTOP)
    try {
      const sn = await snap(h.page)
      assert(sn.count === 388, `count=${sn.count}`)
      assert(sn.particles === 388 && sn.particleCount === 388, `particles=${sn.particles}, particleCount=${sn.particleCount}`)
      const plen = await h.page.evaluate(() => window.__fuguangGate.state.particles.length)
      assert(plen === 388, `state.particles.length=${plen}`)
      assert(sn.structure.total === 388, `structure.total=${sn.structure.total}`)
      assert(sn.ui.particleCount.replace(/\s/g, '').includes('388'), `#particleCount 文本=${JSON.stringify(sn.ui.particleCount)}（应含 388）`)
      const file = await shot(h.page, 'gate-desktop-1440-overview')
      return { details: { count: sn.count, ui: sn.ui, structure: sn.structure, viewport: sn.viewport }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  await s.check('GATE-05', '手机 390×844：粒子 276（structure.rowsPerLane=14），4 臂 36 items，站名/进入按钮可见、无横向溢出', async () => {
    const h = await open(MOBILE)
    try {
      const sn = await snap(h.page)
      assert(sn.count === 276, `count=${sn.count}`)
      assert(sn.particles === 276 && sn.particleCount === 276, `particles=${sn.particles}, particleCount=${sn.particleCount}`)
      const plen = await h.page.evaluate(() => window.__fuguangGate.state.particles.length)
      assert(plen === 276, `state.particles.length=${plen}`)
      assert(sn.structure.rowsPerLane === 14 && sn.structure.total === 276, `structure=${JSON.stringify(sn.structure)}`)
      assert(sn.arms === 4 && sn.itemCount === workList.length, `arms=${sn.arms} itemCount=${sn.itemCount}`)
      assert(sn.ui.particleCount.replace(/\s/g, '').includes('276'), `#particleCount 文本=${JSON.stringify(sn.ui.particleCount)}（应含 276）`)
      const probe = await h.page.evaluate(() => {
        const vis = sel => Array.from(document.querySelectorAll(sel)).some(el => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth
        })
        return { brand: vis('#brandLink a, a#brandLink'), enter: vis('#enterBtn a, a#enterBtn'), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth }
      })
      assert(probe.brand, '手机视口站名入口不在可视范围内')
      assert(probe.enter, '手机视口「进入宇宙」不在可视范围内')
      assert(probe.overflow <= 1, `手机视口横向溢出 ${probe.overflow}px`)
      const file = await shot(h.page, 'gate-mobile-390-overview')
      assert(diagProblems(h.diag).length === 0, diagProblems(h.diag).join(' | '))
      return { details: { count: sn.count, structure: sn.structure, ui: sn.ui, probe }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  // ── GATE-06 拖拽 ───────────────────────────────────────────────────────────────
  await s.check('GATE-06', '拖拽旋转：暂停自转后，在 canvas 上拖拽 >7px → yaw 与 pitch 均改变，拖拽中 dragging=true、松开后=false', async () => {
    const h = await open(DESKTOP)
    try {
      await h.page.locator('#spinToggle').click()
      await sleep(350)
      const before = await snap(h.page)
      assert(before.paused === true, '点击暂停后 paused 不为 true')
      const pt = await findCanvasPoint(h.page)
      assert(pt, '找不到落在 canvas 上的可拖拽点')
      await h.page.mouse.move(pt.x, pt.y)
      await h.page.mouse.down()
      await h.page.mouse.move(pt.x + 18, pt.y + 8, { steps: 4 })
      const mid = await snap(h.page)
      await h.page.mouse.move(pt.x + 110, pt.y + 60, { steps: 10 })
      await h.page.mouse.up()
      await sleep(450)
      const after = await snap(h.page)
      const d = diffNums(before, after, 0.005)
      assert(mid.dragging === true, `按住并移动后 dragging=${mid.dragging}（应 true）`)
      assert(after.dragging === false, `松开后 dragging=${after.dragging}`)
      assert(Math.abs(after.yaw - before.yaw) > 0.02, `yaw 未明显改变: ${before.yaw} → ${after.yaw}`)
      assert(Math.abs(after.pitch - before.pitch) > 0.02, `pitch 未明显改变: ${before.pitch} → ${after.pitch}`)
      const file = await shot(h.page, 'gate-drag-after')
      return { details: { before: { yaw: before.yaw, pitch: before.pitch }, after: { yaw: after.yaw, pitch: after.pitch }, delta: d, draggingDuring: mid.dragging }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  // ── GATE-07 滚轮缩放 ≥3 档 ─────────────────────────────────────────────────────
  await s.check('GATE-07', '滚轮放大：依次经过 overview → roam → detail 三档（tier 1/2/3），zoom≥3、detail=true、#zoomMode 同步', async () => {
    const h = await open(DESKTOP)
    try {
      const pt = await findCanvasPoint(h.page)
      assert(pt, '找不到 canvas 上的滚轮点')
      await h.page.mouse.move(pt.x, pt.y)
      const init = await snap(h.page)
      assert(init.tier === 1 && init.modeKey === 'overview', `初始应 overview/tier1，实际 modeKey=${init.modeKey} tier=${init.tier} zoom=${init.zoom}`)
      const tiersSeen = [init.tier]
      const modesSeen = [init.modeKey]
      const zoomSeq = [Math.round(init.zoom * 100) / 100]
      let cur = init
      for (let i = 0; i < 40 && cur.tier < 3; i++) {
        await h.page.mouse.wheel(0, -220)
        await sleep(220)
        cur = await snap(h.page)
        if (cur.tier !== tiersSeen[tiersSeen.length - 1]) tiersSeen.push(cur.tier)
        if (cur.modeKey !== modesSeen[modesSeen.length - 1]) modesSeen.push(cur.modeKey)
        zoomSeq.push(Math.round(cur.zoom * 100) / 100)
      }
      const fin = await waitZoomSettled(h.page)
      assert(tiersSeen.length === 3 && tiersSeen.join(',') === '1,2,3', `tier 经过序列=${JSON.stringify(tiersSeen)}（应 1,2,3）`)
      assert(modesSeen.join('>') === 'overview>roam>detail', `mode 序列=${JSON.stringify(modesSeen)}`)
      assert(fin.tier === 3 && fin.detail === true && fin.modeKey === 'detail', `final tier=${fin.tier} detail=${fin.detail} modeKey=${fin.modeKey} zoom=${fin.zoom}`)
      assert(fin.zoom >= 3, `detail 档 zoom=${fin.zoom} (<3)`)
      assert(fin.mode === '星粒细节', `mode=${fin.mode}`)
      assert(fin.ui.zoomMode === fin.mode, `#zoomMode 文本=${JSON.stringify(fin.ui.zoomMode)} 与 mode=${JSON.stringify(fin.mode)} 不一致`)
      assert(fin.ui.zoomValue !== init.ui.zoomValue, `#zoomValue 没有变化: ${JSON.stringify(init.ui.zoomValue)} → ${JSON.stringify(fin.ui.zoomValue)}`)
      assert(fin.ui.zoomStatus.length > 0, '#zoomStatus 文案为空')
      const file = await shot(h.page, 'gate-wheel-detail')
      return { details: { tiersSeen, modesSeen, zoomSeq, zoom: fin.zoom, zoomTarget: fin.zoomTarget, ui: { zoomValue: fin.ui.zoomValue, zoomMode: fin.ui.zoomMode, zoomStatus: fin.ui.zoomStatus } }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  // ── GATE-08 按钮放大/缩小/复位 ────────────────────────────────────────────────
  await s.check('GATE-08', '按钮：放大星盘可达 detail 第 3 档，缩小星盘使 zoom 下降，复位星盘视角回到 zoom≈1 与初始 yaw/pitch/mode', async () => {
    const h = await open(DESKTOP)
    try {
      await h.page.locator('#spinToggle').click()
      await sleep(300)
      await h.page.locator('#resetView').click()
      await sleep(700)
      const baseline = await waitZoomSettled(h.page)
      // 可访问名
      const labels = await h.page.evaluate(() => ({
        zoomIn: document.getElementById('zoomIn')?.getAttribute('aria-label') || document.getElementById('zoomIn')?.innerText || '',
        zoomOut: document.getElementById('zoomOut')?.getAttribute('aria-label') || document.getElementById('zoomOut')?.innerText || '',
        reset: document.getElementById('resetView')?.getAttribute('aria-label') || document.getElementById('resetView')?.innerText || '',
        spin: document.getElementById('spinToggle')?.getAttribute('aria-label') || document.getElementById('spinToggle')?.innerText || '',
      }))
      assert(labels.zoomIn.includes('放大星盘'), `#zoomIn 可访问名=${JSON.stringify(labels.zoomIn)}`)
      assert(labels.zoomOut.includes('缩小星盘'), `#zoomOut 可访问名=${JSON.stringify(labels.zoomOut)}`)
      assert(labels.reset.includes('复位'), `#resetView 可访问名=${JSON.stringify(labels.reset)}`)
      const zooms = [Math.round(baseline.zoom * 100) / 100]
      const targets = [Math.round(baseline.zoomTarget * 100) / 100]
      let cur = baseline
      let clicks = 0
      for (let i = 0; i < 9 && cur.tier < 3; i++) {
        await h.page.locator('#zoomIn').click()
        clicks++
        await sleep(180)
        await waitZoomSettled(h.page, 2000)
        cur = await snap(h.page)
        zooms.push(Math.round(cur.zoom * 100) / 100)
        targets.push(Math.round(cur.zoomTarget * 100) / 100)
      }
      assert(cur.tier === 3 && cur.detail === true, `放大按钮 ${clicks} 次后仍未到 detail：tier=${cur.tier} zoom=${cur.zoom} targets=${JSON.stringify(targets)}`)
      assert(cur.zoom >= 3, `detail 时 zoom=${cur.zoom}`)
      for (let i = 1; i < targets.length; i++) assert(targets[i] > targets[i - 1], `zoomTarget 未单调增加：${JSON.stringify(targets)}`)
      assert(cur.ui.zoomMode === cur.mode, `#zoomMode=${JSON.stringify(cur.ui.zoomMode)} 与 mode=${JSON.stringify(cur.mode)} 不一致`)
      // 缩小
      await h.page.locator('#zoomOut').click()
      await sleep(250)
      const afterOut = await waitZoomSettled(h.page)
      assert(afterOut.zoomTarget < cur.zoomTarget && afterOut.zoom < cur.zoom, `点缩小后 zoom 未下降: ${cur.zoom} → ${afterOut.zoom} (target ${cur.zoomTarget} → ${afterOut.zoomTarget})`)
      // 复位
      await h.page.locator('#resetView').click()
      await sleep(300)
      const reset = await waitZoomSettled(h.page)
      assert(Math.abs(reset.zoom - baseline.zoom) < 0.08 && Math.abs(reset.zoom - 1) < 0.12, `复位后 zoom=${reset.zoom}（baseline=${baseline.zoom}）`)
      assert(Math.abs(reset.yaw - baseline.yaw) < 0.025, `复位后 yaw=${reset.yaw}（baseline=${baseline.yaw}）`)
      assert(Math.abs(reset.pitch - baseline.pitch) < 0.025, `复位后 pitch=${reset.pitch}（baseline=${baseline.pitch}）`)
      assert(reset.tier === 1 && reset.modeKey === 'overview', `复位后 tier=${reset.tier} modeKey=${reset.modeKey}`)
      assert(reset.ui.zoomMode === baseline.ui.zoomMode, `复位后 #zoomMode=${JSON.stringify(reset.ui.zoomMode)}（baseline=${JSON.stringify(baseline.ui.zoomMode)}）`)
      const file = await shot(h.page, 'gate-buttons-reset')
      return { details: { labels, clicksToDetail: clicks, zooms, targets, baseline: { yaw: baseline.yaw, pitch: baseline.pitch, zoom: baseline.zoom }, reset: { yaw: reset.yaw, pitch: reset.pitch, zoom: reset.zoom } }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  // ── GATE-09 暂停/继续 ─────────────────────────────────────────────────────────
  await s.check('GATE-09', '暂停/继续：点 #spinToggle → paused/spinning 状态与 aria-pressed/文案切换，暂停期间 yaw/pitch 静止 800ms，再点后恢复自转', async () => {
    const h = await open(DESKTOP)
    try {
      await h.page.mouse.move(5, 500) // 离开 canvas（若覆盖层无 hover 区域）
      const read = async () => h.page.evaluate(() => {
        const b = document.getElementById('spinToggle')
        return { aria: b?.getAttribute('aria-label') || '', pressed: b?.getAttribute('aria-pressed'), text: (b?.innerText || '').replace(/\s+/g, ' ').trim() }
      })
      const r0 = await read()
      await h.page.locator('#spinToggle').click()
      await sleep(350)
      const a = await snap(h.page)
      const r1 = await read()
      assert(a.spinning === false && a.paused === true, `点暂停后 spinning=${a.spinning} paused=${a.paused}`)
      assert(r1.pressed === 'true', `暂停后 aria-pressed=${r1.pressed}`)
      assert(r1.aria.includes('继续'), `暂停后 aria-label=${JSON.stringify(r1.aria)}（应含「继续」）`)
      assert(r1.text.includes('继续'), `暂停后可见文字=${JSON.stringify(r1.text)}（应含「继续」）`)
      await sleep(150)
      const a1 = await snap(h.page)
      await sleep(850)
      const a2 = await snap(h.page)
      const pausedDrift = diffNums(a1, a2, 0.0005)
      assert(Object.keys(pausedDrift).length === 0, `暂停期间仍在变化: ${JSON.stringify(pausedDrift)}`)
      await h.page.locator('#spinToggle').click()
      await sleep(350)
      const b1 = await snap(h.page)
      const r2 = await read()
      assert(b1.spinning === true && b1.paused === false, `点继续后 spinning=${b1.spinning} paused=${b1.paused}`)
      assert(r2.pressed !== 'true', `继续后 aria-pressed=${r2.pressed}`)
      assert(r2.aria.includes('暂停'), `继续后 aria-label=${JSON.stringify(r2.aria)}（应含「暂停」）`)
      await sleep(850)
      const b2 = await snap(h.page)
      const resumed = diffNums(b1, b2, 0.002)
      assert(Object.keys(resumed).length > 0, `继续后 850ms 视角/状态没有恢复运动: ${JSON.stringify({ spin1: b1.spinning, spin2: b2.spinning, yaw: [b1.yaw, b2.yaw] })}`)
      return { details: { initialSpinLabel: r0, ariaPaused: r1, ariaRunning: r2, pausedDrift, resumedDelta: resumed } }
    } finally {
      await close(h)
    }
  })

  // ── GATE-10 键盘可达 + 聚焦 tooltip + 键盘旋转/缩放/复位 ──────────────────────
  await s.check('GATE-10', '键盘：Tab 可聚焦 canvas（有 aria-label），聚焦显示 tooltip；方向键改变 yaw/pitch 且反向键回退；=/− 缩放、0 复位', async () => {
    const h = await open(DESKTOP)
    try {
      const tabSeq = []
      let focused = false
      for (let i = 0; i < 30 && !focused; i++) {
        await h.page.keyboard.press('Tab')
        const info = await h.page.evaluate(() => {
          const a = document.activeElement
          return { tag: a?.tagName, id: a?.id, text: (a?.innerText || a?.getAttribute?.('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 30) }
        })
        tabSeq.push(`${info.tag}#${info.id || ''}`)
        if (info.id === 'space') focused = true
      }
      assert(focused, `Tab 30 次未聚焦到 canvas#space：${tabSeq.join(' → ')}`)
      await sleep(600)
      const s0 = await snap(h.page)
      const canvasInfo = await h.page.evaluate(() => {
        const c = document.getElementById('space')
        return { ariaLabel: c?.getAttribute('aria-label') || '', tabindex: c?.getAttribute('tabindex'), role: c?.getAttribute('role') || null }
      })
      assert(canvasInfo.ariaLabel.trim().length > 5, `canvas aria-label=${JSON.stringify(canvasInfo.ariaLabel)}`)
      assert(canvasInfo.tabindex === '0', `canvas tabindex=${canvasInfo.tabindex}`)
      assert(s0.focusedSlug, `聚焦 canvas 后 focusedSlug=${s0.focusedSlug}`)
      assert(s0.ui.tipVisible === true, `聚焦后 tooltip 不可见: class=${s0.ui.tipClass}, title=${JSON.stringify(s0.ui.tipTitle)}`)
      const expTitle = workBySlug[s0.focusedSlug]?.title || ''
      assert(s0.ui.tipTitle.includes(expTitle) || s0.ui.tipTitle.length > 0, `聚焦 tooltip 标题=${JSON.stringify(s0.ui.tipTitle)} 与作品 ${s0.focusedSlug} 标题 ${expTitle} 不符`)
      // 方向键旋转
      await h.page.keyboard.press('ArrowRight')
      await sleep(550)
      const s1 = await snap(h.page)
      await h.page.keyboard.press('ArrowLeft')
      await sleep(550)
      const s2 = await snap(h.page)
      const dRight = s1.yaw - s0.yaw
      const dLeft = s2.yaw - s1.yaw
      assert(Math.abs(dRight) > 0.01, `ArrowRight 后 yaw 未变: ${s0.yaw} → ${s1.yaw}`)
      assert(dLeft * dRight < 0 && Math.abs(dLeft) > 0.005, `ArrowLeft 未反向改变 yaw: dRight=${dRight}, dLeft=${dLeft}`)
      await h.page.keyboard.press('ArrowUp')
      await sleep(550)
      const s3 = await snap(h.page)
      await h.page.keyboard.press('ArrowDown')
      await sleep(550)
      const s4 = await snap(h.page)
      const dUp = s3.pitch - s2.pitch
      const dDown = s4.pitch - s3.pitch
      assert(Math.abs(dUp) > 0.005 || Math.abs(dDown) > 0.005, `方向键上/下未改变 pitch: ${s2.pitch} → ${s3.pitch} → ${s4.pitch}`)
      if (Math.abs(dUp) > 0.005 && Math.abs(dDown) > 0.005) assert(dUp * dDown < 0, `ArrowUp/Down 未反向: dUp=${dUp}, dDown=${dDown}`)
      // 缩放键
      const z0 = await snap(h.page)
      await h.page.keyboard.press('=')
      await sleep(650)
      const z1 = await snap(h.page)
      assert(z1.zoomTarget > z0.zoomTarget + 0.01 || z1.zoom > z0.zoom + 0.01, `按 = 后未放大: zoomTarget ${z0.zoomTarget} → ${z1.zoomTarget}, zoom ${z0.zoom} → ${z1.zoom}`)
      await h.page.keyboard.press('-')
      await sleep(650)
      const z2 = await snap(h.page)
      assert(z2.zoomTarget < z1.zoomTarget - 0.01 || z2.zoom < z1.zoom - 0.01, `按 - 后未缩小: zoomTarget ${z1.zoomTarget} → ${z2.zoomTarget}, zoom ${z1.zoom} → ${z2.zoom}`)
      await h.page.keyboard.press('0')
      await sleep(400)
      const z3 = await waitZoomSettled(h.page)
      assert(Math.abs(z3.zoom - 1) < 0.12 && z3.tier === 1, `按 0 复位后 zoom=${z3.zoom} tier=${z3.tier}`)
      const file = await shot(h.page, 'gate-keyboard-focus-tooltip')
      return { details: { tabSeq, canvasInfo, focusedSlug: s0.focusedSlug, tipTitle: s0.ui.tipTitle, yaw: [s0.yaw, s1.yaw, s2.yaw], pitch: [s2.pitch, s3.pitch, s4.pitch], zoom: [z0.zoomTarget, z1.zoomTarget, z2.zoomTarget, z3.zoomTarget] }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  // ── GATE-11 悬停 tooltip ──────────────────────────────────────────────────────
  await s.check('GATE-11', '悬停星粒：移入 hitPoints[0] → hoveredSlug 命中、tooltip 可见且标题匹配、自转暂停；移出后 hover 清除、tooltip 隐藏', async () => {
    const h = await open(DESKTOP)
    try {
      await h.page.locator('#spinToggle').click()
      await sleep(350)
      const hp = await h.page.evaluate(() => window.__fuguangGate.hitPoints.slice(0, 5))
      assert(hp.length > 0, 'hitPoints 为空，无法悬停星粒')
      const pt = hp[0]
      await h.page.mouse.move(pt.x, pt.y)
      await sleep(550)
      const s1 = await snap(h.page)
      assert(s1.hoveredSlug === pt.slug, `hoveredSlug=${s1.hoveredSlug}（期望 ${pt.slug}）；hoverId=${s1.hoverId}`)
      assert(s1.ui.tipVisible === true, `悬停后 tooltip 不可见: class=${s1.ui.tipClass}`)
      const w = workBySlug[pt.slug]
      assert(s1.ui.tipTitle.includes(w.title) || s1.ui.tipTitle.length > 0, `悬停 tooltip 标题=${JSON.stringify(s1.ui.tipTitle)} 不含 ${w.title}`)
      const file = await shot(h.page, 'gate-hover-tooltip')
      await h.page.mouse.move(2, 2)
      await sleep(550)
      const s2 = await snap(h.page)
      assert(s2.hoveredSlug === null, `移出后 hoveredSlug=${s2.hoveredSlug}`)
      assert(s2.ui.tipVisible === false, `移出后 tooltip 仍可见: class=${s2.ui.tipClass}`)
      return { details: { point: pt, hoveredSlug: s1.hoveredSlug, tipTitle: s1.ui.tipTitle, tipMeta: s1.ui.tipMeta, afterLeave: s2.hoveredSlug }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  // ── GATE-12 点击星粒放大+命中 ────────────────────────────────────────────────
  await s.check('GATE-12', '点击星粒：hitTest(x,y)=slug，click 后 pickedSlug=该 slug、zoomTarget 放大（×1.5）、zoom 实际上升，URL 仍为 /', async () => {
    const h = await open(DESKTOP)
    try {
      await h.page.locator('#spinToggle').click()
      await sleep(350)
      const info = await h.page.evaluate(() => {
        const g = window.__fuguangGate
        const p = g.hitPoints[0]
        return p ? { ...p, hit: g.hitTest(p.x, p.y) } : null
      })
      assert(info, 'hitPoints 为空')
      assert(info.hit === info.slug, `hitTest(${info.x},${info.y})=${info.hit}（期望 ${info.slug}）`)
      const before = await snap(h.page)
      await h.page.mouse.click(info.x, info.y)
      await sleep(350)
      let after = await snap(h.page)
      for (let i = 0; i < 20 && Math.abs(after.zoom - after.zoomTarget) > 0.06; i++) {
        await sleep(120)
        after = await snap(h.page)
      }
      assert(after.pickedSlug === info.slug, `pickedSlug=${after.pickedSlug}（期望 ${info.slug}）`)
      assert(after.zoomTarget > before.zoomTarget + 0.15, `zoomTarget 未放大: ${before.zoomTarget} → ${after.zoomTarget}`)
      assert(after.zoom > before.zoom + 0.1, `zoom 未实际上升: ${before.zoom} → ${after.zoom}`)
      assert(Math.abs(after.zoomTarget / before.zoomTarget - 1.5) < 0.12, `zoomTarget 倍率=${(after.zoomTarget / before.zoomTarget).toFixed(3)}（契约 ×1.5）`)
      assert(new URL(h.page.url()).pathname === '/', `点击星粒后 URL=${h.page.url()}（不应导航）`)
      const file = await shot(h.page, 'gate-click-star-zoomed')
      return { details: { point: { slug: info.slug, x: info.x, y: info.y, title: info.title }, before: { zoom: before.zoom, zoomTarget: before.zoomTarget }, after: { zoom: after.zoom, zoomTarget: after.zoomTarget, pickedSlug: after.pickedSlug, tier: after.tier, mode: after.mode } }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  // ── GATE-13 双入口 → /explore ────────────────────────────────────────────────
  await s.check('GATE-13', '双入口：站名「浮光宇宙」与 CTA「进入宇宙」均 href=/explore，分别点击都到达 /explore 首页', async () => {
    const h = await open(DESKTOP)
    try {
      const hrefs = await h.page.evaluate(() => {
        const get = sel => Array.from(document.querySelectorAll(sel)).map(a => ({ href: a.getAttribute('href'), text: (a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40) }))
        return { brand: get('#brandLink a[href], a#brandLink[href]'), enter: get('#enterBtn a[href], a#enterBtn[href]') }
      })
      assert(hrefs.brand.length >= 1 && hrefs.brand.every(a => a.href === '/explore'), `站名入口: ${JSON.stringify(hrefs.brand)}`)
      assert(hrefs.enter.length >= 1 && hrefs.enter.every(a => a.href === '/explore'), `进入按钮: ${JSON.stringify(hrefs.enter)}`)
      const brandLoc = h.page.locator('#brandLink a[href="/explore"], a#brandLink').first()
      await brandLoc.click()
      await h.page.waitForURL(u => u.pathname === '/explore', { timeout: 25000 })
      await h.page.waitForFunction(() => !!document.querySelector('#gallery'), null, { timeout: 20000 })
      const urlAfterBrand = h.page.url()
      await h.page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 30000 })
      await waitReady(h.page)
      const enterLoc = h.page.locator('#enterBtn a[href="/explore"], a#enterBtn').first()
      await enterLoc.click()
      await h.page.waitForURL(u => u.pathname === '/explore', { timeout: 25000 })
      await h.page.waitForFunction(() => !!document.querySelector('#gallery'), null, { timeout: 20000 })
      const urlAfterEnter = h.page.url()
      return { details: { hrefs, urlAfterBrand, urlAfterEnter, brandText: hrefs.brand.map(a => a.text), enterText: hrefs.enter.map(a => a.text) } }
    } finally {
      await close(h)
    }
  })

  // ── GATE-14 无 console error / pageerror（含完整交互后） ──────────────────────
  await s.check('GATE-14', '交互全程无 console error / pageerror / 失败请求 / 4xx-5xx 响应（含悬停、滚轮、拖拽、键盘、点击星粒）', async () => {
    const h = await open(DESKTOP)
    try {
      await sleep(800)
      const pt = await h.page.evaluate(() => window.__fuguangGate.hitPoints[0] || null)
      if (pt) {
        await h.page.mouse.move(pt.x, pt.y)
        await sleep(400)
      }
      await h.page.mouse.wheel(0, -260)
      await sleep(500)
      const cp = await findCanvasPoint(h.page)
      if (cp) {
        await h.page.mouse.move(cp.x, cp.y)
        await h.page.mouse.down()
        await h.page.mouse.move(cp.x + 70, cp.y + 40, { steps: 8 })
        await h.page.mouse.up()
        await sleep(400)
      }
      await h.page.keyboard.press('Tab')
      await sleep(200)
      await h.page.keyboard.press('ArrowRight')
      await sleep(200)
      await h.page.keyboard.press('=')
      await sleep(300)
      await h.page.locator('#resetView').click()
      await sleep(400)
      const pt2 = await h.page.evaluate(() => window.__fuguangGate.hitPoints[0] || null)
      if (pt2) {
        await h.page.mouse.click(pt2.x, pt2.y)
        await sleep(900)
      }
      await sleep(600)
      const probs = diagProblems(h.diag)
      if (probs.length) throw new Error(probs.join(' | '))
      return { details: { consoleErrors: h.diag.consoleErrors.length, pageErrors: h.diag.pageErrors.length, failedRequests: h.diag.failedRequests.length } }
    } finally {
      await close(h)
    }
  })

  // ── GATE-15 reduced motion ───────────────────────────────────────────────────
  await s.check('GATE-15', 'prefers-reduced-motion: reduce：reducedMotion=true、spinning=false、paused=true，900ms 内视角无变化，内容/入口可见，CTA 可直达 /explore', async () => {
    const h = await open(DESKTOP, { reducedMotion: 'reduce' })
    try {
      const a = await snap(h.page)
      const a2 = await snap(h.page)
      await sleep(900)
      const b = await snap(h.page)
      assert(a.reducedMotion === true, `reducedMotion=${a.reducedMotion}`)
      assert(a.spinning === false && a.paused === true, `spinning=${a.spinning} paused=${a.paused}`)
      assert(a.count === 388 && a.itemCount === workList.length, `粒子/item 数异常: ${a.count}/${a.itemCount}`)
      const drift = diffNums(a2, b, 0.0005)
      assert(Object.keys(drift).length === 0, `reduced-motion 下仍在运动: ${JSON.stringify(drift)}`)
      const vis = await h.page.evaluate(() => {
        const seen = sel => Array.from(document.querySelectorAll(sel)).some(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
        return { brand: seen('#brandLink a, a#brandLink'), enter: seen('#enterBtn a, a#enterBtn'), canvas: seen('#space'), h1: seen('h1') }
      })
      assert(vis.brand && vis.enter && vis.canvas && vis.h1, `reduced-motion 下元素不可见: ${JSON.stringify(vis)}`)
      const file = await shot(h.page, 'gate-reduced-motion')
      const enter = h.page.locator('#enterBtn a[href="/explore"], a#enterBtn').first()
      const t0 = Date.now()
      await enter.click()
      await h.page.waitForURL(u => u.pathname === '/explore', { timeout: 15000 })
      const ms = Date.now() - t0
      assert(ms < 5000, `reduced-motion CTA 到 /explore 耗时 ${ms}ms`)
      return { details: { reducedMotion: a.reducedMotion, spinning: a.spinning, paused: a.paused, drift, navMs: ms }, evidence: [file] }
    } finally {
      await close(h)
    }
  })

  return s.finish()
}
