/* =========================================================
   浮光宇宙 · 星门（/）类型契约
   GateItem 由 Server Component 生成后传给客户端星盘；
   其余类型供引擎、诊断对象与 React 页面共用。
   ========================================================= */

import type { CategoryId, DeviceId } from './types'
import type { GateEngineState } from './gate-engine'

export type GateOrientation = 'landscape' | 'portrait'

export type GateZoomMode = '全景观测' | '星系漫游' | '星粒细节'

export type GateHoverSource = 'pointer' | 'keyboard'

/** 一枚星粒对应的作品（只含星门需要的字段，可安全序列化传给客户端） */
export interface GateItem {
  slug: string
  title: string
  author: string
  role: string
  category: CategoryId
  categoryName: string
  orientation: GateOrientation
  device: DeviceId
  weight: number
  thumb: string
  kind: string
  meta: string
}

export interface GateView {
  zoom: number
  zoomTarget: number
  mode: GateZoomMode
  min: number
  max: number
}

export interface GateHoverPayload {
  item: GateItem
  x: number
  y: number
  source: GateHoverSource
}

/** 当前帧里位于视口内的星粒投影（给 E2E 找可点位置用） */
export interface GateProjectedSnapshot {
  id: number
  slug: string
  title: string
  x: number
  y: number
  radius: number
  depth: number
  /** 该点当前确实是画布最上层、且命中这枚星粒（未被站名/按钮遮挡） */
  hittable: boolean
}

export interface GateHitPoint {
  id: number
  slug: string
  title: string
  x: number
  y: number
  radius: number
}

export interface GateStructureSnapshot {
  arms: number
  lanesPerArm: number
  rowsPerLane: number
  core: number
  inner: number
  middle: number
  armParticles: number
  tips: number
  total: number
}

/**
 * window.__fuguangGate —— 只读诊断对象（E2E / QA 用，不是产品接口）。
 * 所有数值都是 getter：跟随星盘实时状态，不需要轮询刷新。
 */
export interface GateDiagnostics {
  readonly items: readonly GateItem[]
  readonly itemCount: number
  readonly itemSlugs: string[]
  readonly arms: number
  readonly lanes: number
  readonly armCount: number
  readonly laneCount: number
  /** 当前视口下的粒子总数：桌面 388 / 手机 276 */
  readonly particles: number
  readonly particleCount: number
  /** 与 particleCount 等价的短别名（QA 约定） */
  readonly count: number
  /** 星盘上实际出现的不同作品数：应为 36 */
  readonly distinctItems: number
  readonly ready: boolean
  readonly zoom: number
  readonly zoomTarget: number
  readonly zoomMin: number
  readonly zoomMax: number
  readonly mode: GateZoomMode
  /** overview | roam | detail */
  readonly modeKey: 'overview' | 'roam' | 'detail'
  /** 1 = 全景观测，2 = 星系漫游，3 = 星粒细节 */
  readonly tier: 1 | 2 | 3
  readonly detail: boolean
  readonly yaw: number
  readonly pitch: number
  readonly roll: number
  readonly spinning: boolean
  /** 与 spinning 相反（QA 约定） */
  readonly paused: boolean
  readonly dragging: boolean
  readonly reducedMotion: boolean
  /** rAF 循环当前是否在跑（页面隐藏时会停） */
  readonly loopActive: boolean
  readonly hoverId: number
  readonly hoveredSlug: string | null
  readonly focusedSlug: string | null
  readonly pickedSlug: string | null
  readonly state: GateEngineState
  readonly projected: GateProjectedSnapshot[]
  /** 当前可直接悬停 / 点击的星粒点（已排除被链接、按钮遮挡的位置） */
  readonly hitPoints: GateHitPoint[]
  readonly structure: GateStructureSnapshot
  readonly viewport: { readonly width: number; readonly height: number; readonly dpr: number; readonly isMobile: boolean }
  /** 纯查询：屏幕坐标 (x, y) 当前命中的星粒 slug；没命中返回 null */
  hitTest(x: number, y: number): string | null
}

declare global {
  interface Window {
    __fuguangGate?: GateDiagnostics
    /** 兼容旧 demo 名字，指向同一份只读诊断对象 */
    __galaxy?: GateDiagnostics
  }
}
