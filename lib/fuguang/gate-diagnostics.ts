/* =========================================================
   浮光宇宙 · 星门 E2E 只读诊断
   window.__fuguangGate —— 给 QA / Playwright 读取实时星盘状态，
   不是产品接口，不参与渲染逻辑。
   ========================================================= */

import type { FuguangGate } from './gate-engine'
import type {
  GateDiagnostics,
  GateHitPoint,
  GateProjectedSnapshot,
  GateStructureSnapshot,
  GateZoomMode,
} from './gate-types'

const round2 = (n: number) => Math.round(n * 100) / 100

function modeKeyOf(mode: GateZoomMode): 'overview' | 'roam' | 'detail' {
  if (mode === '星系漫游') return 'roam'
  if (mode === '星粒细节') return 'detail'
  return 'overview'
}

function tierOf(mode: GateZoomMode): 1 | 2 | 3 {
  if (mode === '星系漫游') return 2
  if (mode === '星粒细节') return 3
  return 1
}

export function createGateDiagnostics(gate: FuguangGate): GateDiagnostics {
  const state = gate.state
  const items = gate.items
  const canvas = gate.canvas

  function topHitAt(x: number, y: number): number {
    const pj = state.projected
    for (let i = pj.length - 1; i >= 0; i--) {
      const q = pj[i]
      const dx = x - q.sx
      const dy = y - q.sy
      const rr = q.sr * 1.05 + 2
      if (dx * dx + dy * dy <= rr * rr) return q.p.id
    }
    return -1
  }

  function isSafeCanvasPoint(x: number, y: number): boolean {
    if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') return false
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false
    const el = document.elementFromPoint(x, y)
    return el === canvas
  }

  function projectedSnapshots(): GateProjectedSnapshot[] {
    const pj = state.projected
    const out: GateProjectedSnapshot[] = []
    for (let i = 0; i < pj.length; i++) {
      const q = pj[i]
      const item = items[q.p.item]
      if (!item) continue
      const x = round2(q.sx)
      const y = round2(q.sy)
      const top = topHitAt(q.sx, q.sy)
      out.push({
        id: q.p.id,
        slug: item.slug,
        title: item.title,
        x,
        y,
        radius: round2(q.sr),
        depth: round2(q.depth),
        hittable: top === q.p.id && isSafeCanvasPoint(q.sx, q.sy),
      })
    }
    return out
  }

  function hitPointsNow(): GateHitPoint[] {
    const pj = state.projected
    const out: GateHitPoint[] = []
    for (let i = pj.length - 1; i >= 0; i--) {
      const q = pj[i]
      const item = items[q.p.item]
      if (!item) continue
      if (topHitAt(q.sx, q.sy) !== q.p.id) continue
      if (!isSafeCanvasPoint(q.sx, q.sy)) continue
      out.push({
        id: q.p.id,
        slug: item.slug,
        title: item.title,
        x: round2(q.sx),
        y: round2(q.sy),
        radius: round2(q.sr),
      })
    }
    /* 让列表更稳定：先给外圈、画面中下部（远离标题/按钮）的可点星粒 */
    out.sort((a, b) => b.y - a.y || a.x - b.x)
    return out
  }

  function structureNow(): GateStructureSnapshot {
    let core = 0
    let inner = 0
    let middle = 0
    let armParticles = 0
    let tips = 0
    for (let i = 0; i < state.particles.length; i++) {
      const role = state.particles[i].role
      if (role === 'core') core++
      else if (role === 'inner') inner++
      else if (role === 'middle') middle++
      else if (role === 'arm') armParticles++
      else if (role === 'tip') tips++
    }
    return {
      arms: state.arms,
      lanesPerArm: state.lanes,
      rowsPerLane: state.isMobile ? 14 : 21,
      core,
      inner,
      middle,
      armParticles,
      tips,
      total: state.particles.length,
    }
  }

  const diag: GateDiagnostics = {
    get items() {
      return gate.items
    },
    get arms() {
      return state.arms
    },
    get lanes() {
      return state.lanes
    },
    get armCount() {
      return state.arms
    },
    get laneCount() {
      return state.lanes
    },
    get count() {
      return state.particles.length
    },
    get particles() {
      return state.particles.length
    },
    get particleCount() {
      return state.particles.length
    },
    get itemCount() {
      return items.length
    },
    get itemSlugs() {
      return items.map(it => it.slug)
    },
    get distinctItems() {
      const seen = new Set<number>()
      for (let i = 0; i < state.particles.length; i++) seen.add(state.particles[i].item)
      return seen.size
    },
    get ready() {
      return state.ready
    },
    get zoom() {
      return state.zoom
    },
    get zoomTarget() {
      return state.zoomTarget
    },
    get zoomMin() {
      return state.zoomMin
    },
    get zoomMax() {
      return state.zoomMax
    },
    get mode() {
      return state.mode
    },
    get modeKey() {
      return modeKeyOf(state.mode)
    },
    get tier() {
      return tierOf(state.mode)
    },
    get detail() {
      return state.mode === '星粒细节'
    },
    get yaw() {
      return state.yaw
    },
    get pitch() {
      return state.pitch
    },
    get roll() {
      return state.roll
    },
    get spinning() {
      return state.spinning
    },
    get paused() {
      return !state.spinning
    },
    get dragging() {
      return state.dragging
    },
    get reducedMotion() {
      return state.reducedMotion
    },
    get loopActive() {
      return state.loopActive
    },
    get hoverId() {
      return state.hoverId
    },
    get hoveredSlug() {
      return state.hoverItem ? state.hoverItem.slug : null
    },
    get focusedSlug() {
      return state.focusItem ? state.focusItem.slug : null
    },
    get pickedSlug() {
      return state.pickedSlug
    },
    get state() {
      return state
    },
    get projected() {
      return projectedSnapshots()
    },
    get hitPoints() {
      return hitPointsNow()
    },
    get structure() {
      return structureNow()
    },
    get viewport() {
      return { width: state.w, height: state.h, dpr: state.dpr, isMobile: state.isMobile }
    },
    hitTest(x: number, y: number) {
      const id = topHitAt(x, y)
      if (id < 0) return null
      const q = state.projected.find(item => item.p.id === id)
      if (!q) return null
      const item = items[q.p.item]
      return item ? item.slug : null
    },
  }

  return diag
}
