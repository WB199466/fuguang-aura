/* =========================================================
   浮光宇宙 · 图片粒子星盘（React / TypeScript 正式版）
   2D Canvas 伪 3D：四条“大河式”主旋臂 + 双环核区 + 外缘星环。
   —— 所有星粒都来自真实作品缩略图（/v2/thumbs）。
   算法移植自 v0.2 demo 的 galaxy.js（保留四旋臂 × 四轨、388/276 粒子、
   36 件作品全部入盘、横铺满幅的排布与视觉参数），并补全：
   · 完整清理（监听 / rAF / 计时器）
   · 页面隐藏时暂停 rAF，可见时恢复
   · 键盘聚焦星粒的 tooltip、点击命中记录
   · 悬停/聚焦提示去重通知、诊断所需的粒子结构元数据
   ========================================================= */

import type { GateHoverPayload, GateItem, GateView, GateZoomMode } from './gate-types'

const TAU = Math.PI * 2
const CAMERA_DISTANCE = 4.8
const SPRITE_SCALE = 128 / 96
const YAW0 = 0.30
const PITCH0 = 0.32
const PITCH_MOBILE = 0.43
const ROLL0 = -0.08
const ZOOM_MIN = 1
const ARMS = 4
const LANES = 4
const TWIST = 2.65
const ARM_START = 0.255
const ARM_END = 1.02
const SPRING_PHASE = 0.36
/* 四条轨道在盘面法向上的偏移（无量纲）。lane/r 后变成角度，轨道间物理间距恒定。 */
const LANE_UNITS = [-0.053, -0.0177, 0.0177, 0.053]
const ROWS_DESKTOP = 21
const ROWS_MOBILE = 14
const CORE_COUNT = 8
const INNER_COUNT = 10
const MIDDLE_COUNT = 18
const TIPS_PER_ARM = 4

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* 近似正态分布，让旋臂和核球有柔和的边缘散布 */
function gauss(rng: () => number): number {
  return (rng() + rng() + rng() - 1.5) * 2
}

function pickWeighted(rng: () => number, weights: number[]): number {
  let total = 0
  for (let i = 0; i < weights.length; i++) total += weights[i]
  let r = rng() * total
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]
    if (r <= 0) return i
  }
  return weights.length - 1
}

const ACCENTS: Record<string, { ring: string; glow: string }> = {
  guofeng: { ring: '#F2C583', glow: 'rgba(247,178,92,.34)' },
  landscape: { ring: '#A9DFC5', glow: 'rgba(112,214,169,.26)' },
  city: { ring: '#A5E4EA', glow: 'rgba(108,225,230,.28)' },
  anime: { ring: '#F5B9A8', glow: 'rgba(255,151,138,.28)' },
  people: { ring: '#F2C2A8', glow: 'rgba(242,116,99,.28)' },
  minimal: { ring: '#EBE4D6', glow: 'rgba(235,228,214,.18)' },
  scifi: { ring: '#A7D7F4', glow: 'rgba(108,176,240,.30)' },
  life: { ring: '#E7D09A', glow: 'rgba(226,189,121,.25)' },
  legacy: { ring: '#D9B68A', glow: 'rgba(225,166,104,.25)' },
}

const DUST_COLORS = ['255,212,156', '255,164,102', '255,92,66', '255,235,213', '130,222,232', '177,149,255']
const DUST_WEIGHTS = [0.30, 0.20, 0.14, 0.17, 0.12, 0.07]

function buildStarColors() {
  return {
    ivory: '255,244,226',
    gold: '255,224,178',
    ember: '255,150,116',
    cyan: '132,224,234',
    white: '255,255,255',
  }
}

export type GateParticleRole = 'core' | 'inner' | 'middle' | 'arm' | 'tip'

export interface GateParticle {
  id: number
  x: number
  y: number
  z: number
  r: number
  item: number
  alpha: number
  phase: number
  speed: number
  role: GateParticleRole
  arm?: number
  lane?: number
  row?: number
}

export interface GateProjected {
  p: GateParticle
  sx: number
  sy: number
  depth: number
  sr: number
  half: number
  alpha: number
}

export interface GateStar {
  x: number
  y: number
  r: number
  color: string
  a: number
  phase: number
  speed: number
}

export interface GateDust {
  x: number
  y: number
  z: number
  size: number
  color: number
  alpha: number
  phase: number
  speed: number
}

export interface GatePinch {
  dist: number
  mx: number
  my: number
}

export interface GatePoint {
  x: number
  y: number
}

export interface GateEngineState {
  w: number
  h: number
  dpr: number
  cx: number
  cy: number
  baseScale: number
  isMobile: boolean
  yaw: number
  pitch: number
  roll: number
  arms: number
  lanes: number
  zoom: number
  zoomTarget: number
  zoomMin: number
  zoomMax: number
  panX: number
  panY: number
  panXTarget: number
  panYTarget: number
  yawVel: number
  pitchVel: number
  spinning: boolean
  dragging: boolean
  pinch: GatePinch | null
  pointers: Map<number, GatePoint>
  hoverId: number
  hoverItem: GateItem | null
  hoverSource: 'pointer' | 'keyboard' | null
  focusId: number
  focusItem: GateItem | null
  pickedId: number
  pickedSlug: string | null
  projected: GateProjected[]
  particles: GateParticle[]
  stars: GateStar[]
  dust: GateDust[]
  lastMouse: GatePoint | null
  reducedMotion: boolean
  ready: boolean
  loopActive: boolean
  mode: GateZoomMode
  lastReportZoom: number
  lastReportTarget: number
  lastReportMode: string
}

export interface GateEngineCallbacks {
  onViewChange?: (view: GateView) => void
  onSpinChange?: (spinning: boolean) => void
  onHover?: (payload: GateHoverPayload | null) => void
  onAnnounce?: (message: string) => void
  onParticlesChange?: (count: number) => void
}

export interface FuguangGate {
  readonly canvas: HTMLCanvasElement
  readonly items: readonly GateItem[]
  readonly state: GateEngineState
  readonly ready: Promise<boolean>
  zoomIn(): void
  zoomOut(): void
  zoomAt(x: number, y: number, factor: number): boolean
  zoomTo(z: number): void
  resetView(): void
  setSpinning(value: boolean): void
  toggleSpin(): boolean
  destroy(): void
}

interface Gesture {
  x: number
  y: number
  t: number
  moved: number
  multi: boolean
  lastMoveT: number
  lastX: number
  lastY: number
}

interface HoverNotice {
  id: number
  x: number
  y: number
  source: 'pointer' | 'keyboard'
}

export function createGateGalaxy(
  canvas: HTMLCanvasElement,
  items: readonly GateItem[],
  opts: GateEngineCallbacks = {},
): FuguangGate {
  const ctxMaybe = canvas.getContext('2d', { alpha: false })
  if (!ctxMaybe) throw new Error('当前浏览器不支持 Canvas 2D')
  /* 显式非空类型：TS 不会把 const 的空值收窄带进下面的嵌套函数 */
  const ctx: CanvasRenderingContext2D = ctxMaybe

  const weights = items.map(it => it.weight)
  const state: GateEngineState = {
    w: 0,
    h: 0,
    dpr: 1,
    cx: 0,
    cy: 0,
    baseScale: 414,
    isMobile: false,
    yaw: YAW0,
    pitch: PITCH0,
    roll: ROLL0,
    arms: ARMS,
    lanes: LANES,
    zoom: 1,
    zoomTarget: 1,
    zoomMin: ZOOM_MIN,
    zoomMax: 6.2,
    panX: 0,
    panY: 0,
    panXTarget: 0,
    panYTarget: 0,
    yawVel: 0,
    pitchVel: 0,
    spinning: true,
    dragging: false,
    pinch: null,
    pointers: new Map<number, GatePoint>(),
    hoverId: -1,
    hoverItem: null,
    hoverSource: null,
    focusId: -1,
    focusItem: null,
    pickedId: -1,
    pickedSlug: null,
    projected: [],
    particles: [],
    stars: [],
    dust: [],
    lastMouse: null,
    reducedMotion: false,
    ready: false,
    loopActive: false,
    mode: '全景观测',
    lastReportZoom: -1,
    lastReportTarget: -1,
    lastReportMode: '',
  }

  const reduceQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  state.reducedMotion = !!(reduceQuery && reduceQuery.matches)
  state.spinning = !state.reducedMotion

  let destroyed = false
  let bgCanvas: HTMLCanvasElement | null = null
  let coreGlow: HTMLCanvasElement | null = null
  let dustSprites: HTMLCanvasElement[] = []
  // 先用统一朱砂星粒即时点亮星盘；每张真图就绪后再逐颗换成对应缩略图。
  // 这样慢网络下不会因为等待 36 张图而空转，超时后晚到的图也能补上。
  const sprites: Array<HTMLCanvasElement | null> = items.map(() => makeFallbackSprite())
  const loaded: boolean[] = items.map(() => false)
  const loadTimers = new Set<number>()

  /* ---------- 就绪 promise ---------- */
  let readySettled = false
  let resolveReady: ((value: boolean) => void) | null = null
  const ready = new Promise<boolean>(resolve => {
    resolveReady = resolve
  })
  function settleReady(value: boolean) {
    if (readySettled) return
    readySettled = true
    resolveReady?.(value)
  }

  /* ---------- 把缩略图变成带描边与辉光的圆形 sprite ---------- */
  function makeSprite(img: HTMLImageElement, item: GateItem): HTMLCanvasElement {
    const S = 256
    const R = 96
    const c = document.createElement('canvas')
    c.width = S
    c.height = S
    const g = c.getContext('2d')
    if (!g) return c
    const accent = ACCENTS[item.category] || ACCENTS.legacy

    /* 外圈辉光 */
    const grad = g.createRadialGradient(S / 2, S / 2, R * 0.82, S / 2, S / 2, S / 2)
    grad.addColorStop(0, accent.glow)
    grad.addColorStop(0.45, accent.glow.replace(/[\d.]+\)$/, '0.14)'))
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, S, S)

    /* 圆形裁切：人像偏上取景，保住脸；横幅取中心 */
    g.save()
    g.beginPath()
    g.arc(S / 2, S / 2, R, 0, TAU)
    g.clip()
    if (img && img.naturalWidth > 0) {
      const sw = img.naturalWidth
      const sh = img.naturalHeight
      const side = Math.min(sw, sh)
      const portrait = sh > sw
      const focusY = item.orientation === 'landscape' ? 0.5 : 0.24
      const sx = (sw - side) * 0.5
      const sy = portrait ? clamp(focusY * sh - side * 0.5, 0, sh - side) : (sh - side) * 0.5
      g.drawImage(img, sx, sy, side, side, S / 2 - R, S / 2 - R, R * 2, R * 2)
    } else {
      const fallback = g.createLinearGradient(S / 2 - R, S / 2 - R, S / 2 + R, S / 2 + R)
      fallback.addColorStop(0, '#7B1116')
      fallback.addColorStop(0.5, '#2A0B0F')
      fallback.addColorStop(1, '#0A0507')
      g.fillStyle = fallback
      g.fillRect(S / 2 - R, S / 2 - R, R * 2, R * 2)
    }

    /* 内圈压暗，光从画心透出来 */
    const shade = g.createRadialGradient(S / 2, S / 2, R * 0.35, S / 2, S / 2, R)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(0.7, 'rgba(5,2,4,.08)')
    shade.addColorStop(1, 'rgba(5,2,4,.58)')
    g.fillStyle = shade
    g.fillRect(S / 2 - R, S / 2 - R, R * 2, R * 2)
    g.restore()

    /* 鎏金外环 + 内侧象牙细线 */
    g.lineWidth = 4.2
    g.strokeStyle = accent.ring
    g.beginPath()
    g.arc(S / 2, S / 2, R + 2.4, 0, TAU)
    g.stroke()
    g.lineWidth = 1.2
    g.strokeStyle = 'rgba(255,238,208,.32)'
    g.beginPath()
    g.arc(S / 2, S / 2, R - 3.5, 0, TAU)
    g.stroke()

    /* 四枚罗盘小刻度 */
    g.strokeStyle = accent.ring
    g.lineWidth = 3.4
    g.lineCap = 'round'
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4
      g.beginPath()
      g.arc(S / 2, S / 2, R + 2.4, a - 0.05, a + 0.05)
      g.stroke()
    }
    return c
  }

  function makeFallbackSprite(): HTMLCanvasElement {
    const S = 256
    const R = 96
    const c = document.createElement('canvas')
    c.width = S
    c.height = S
    const g = c.getContext('2d')
    if (!g) return c
    const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, R)
    grad.addColorStop(0, '#B52A21')
    grad.addColorStop(0.55, '#511015')
    grad.addColorStop(1, '#150708')
    g.fillStyle = grad
    g.beginPath()
    g.arc(S / 2, S / 2, R, 0, TAU)
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#D9B68A'
    g.beginPath()
    g.arc(S / 2, S / 2, R + 2.4, 0, TAU)
    g.stroke()
    return c
  }

  function loadImage(
    src: string,
    onLate: (img: HTMLImageElement) => void,
  ): Promise<HTMLImageElement | null> {
    return new Promise(resolve => {
      let settled = false
      let timer = 0
      const img = new Image()
      img.decoding = 'async'
      const done = (value: HTMLImageElement | null) => {
        if (settled) return
        settled = true
        if (timer) {
          window.clearTimeout(timer)
          loadTimers.delete(timer)
        }
        resolve(value)
      }
      timer = window.setTimeout(() => done(null), 9000)
      loadTimers.add(timer)
      img.onload = () => {
        if (settled) onLate(img)
        else done(img)
      }
      img.onerror = () => done(null)
      img.src = src
    })
  }

  const spritesReady = Promise.all(
    items.map((item, idx) =>
      loadImage(item.thumb, img => {
        if (destroyed || !img.naturalWidth) return
        loaded[idx] = true
        sprites[idx] = makeSprite(img, item)
      }).then(img => {
        if (destroyed || !img || !img.naturalWidth) return
        loaded[idx] = true
        sprites[idx] = makeSprite(img, item)
      }),
    ),
  ).then(() => {
    if (destroyed) return
    state.ready = true
    settleReady(true)
  })

  /* ---------- 静态背景：暗夜、红色星云与深空 ---------- */
  function buildBackground() {
    const w = state.w
    const h = state.h
    const dpr = state.dpr
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w * dpr))
    c.height = Math.max(1, Math.round(h * dpr))
    const x = c.getContext('2d')
    if (!x) return
    x.setTransform(dpr, 0, 0, dpr, 0, 0)

    x.fillStyle = '#050305'
    x.fillRect(0, 0, w, h)
    const base = x.createLinearGradient(0, 0, 0, h)
    base.addColorStop(0, '#080407')
    base.addColorStop(0.43, '#0C0507')
    base.addColorStop(1, '#050305')
    x.fillStyle = base
    x.fillRect(0, 0, w, h)

    function blob(cx: number, cy: number, rx: number, ry: number, rot: number, rgb: string, alpha: number) {
      if (!x) return
      x.save()
      x.translate(cx, cy)
      x.rotate(rot)
      x.scale(rx, ry)
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, 1)
      gr.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')')
      gr.addColorStop(0.3, 'rgba(' + rgb + ',' + alpha * 0.76 + ')')
      gr.addColorStop(0.62, 'rgba(' + rgb + ',' + alpha * 0.3 + ')')
      gr.addColorStop(1, 'rgba(' + rgb + ',0)')
      x.fillStyle = gr
      x.fillRect(-1, -1, 2, 2)
      x.restore()
    }

    x.globalCompositeOperation = 'lighter'
    const tiny = Math.min(w, h)

    /* 主要光晕：朱砂红为主，紫、青、金在边缘撞色 */
    blob(w * 0.5, h * 0.56, w * 0.52, h * 0.42, -0.18, '158,24,22', 0.34)
    blob(w * 0.15, h * 0.3, w * 0.25, h * 0.33, 0.3, '126,23,86', 0.28)
    blob(w * 0.84, h * 0.24, w * 0.22, h * 0.3, -0.15, '21,102,121', 0.25)
    blob(w * 0.81, h * 0.64, w * 0.24, h * 0.3, 0.12, '219,63,43', 0.2)
    blob(w * 0.1, h * 0.76, w * 0.2, h * 0.26, -0.2, '69,29,112', 0.24)
    blob(w * 0.51, h * 0.56, w * 0.3, h * 0.25, 0.4, '244,116,60', 0.12)
    blob(w * 0.7, h * 0.38, w * 0.23, h * 0.17, -0.5, '236,172,80', 0.15)

    /* 小幅云团：让星云有跌宕的层次 */
    const rng = mulberry32(20261216)
    for (let i = 0; i < 24; i++) {
      const a = rng() * TAU
      const d = 0.12 + rng() * 0.48
      const bx = w * 0.5 + Math.cos(a) * w * d
      const by = h * 0.55 + Math.sin(a) * h * d * 0.62
      const rx = (0.06 + rng() * 0.11) * w
      const ry = (0.035 + rng() * 0.085) * h
      const rgb = ['199,46,31', '123,20,58', '247,102,58', '75,40,125', '18,110,128', '224,139,66'][Math.floor(rng() * 6)]
      blob(bx, by, rx, ry, rng() * Math.PI, rgb, 0.055 + rng() * 0.085)
    }

    /* 云丝：拉长的低频辉光 */
    for (let i = 0; i < 8; i++) {
      const bx = w * (0.2 + rng() * 0.6)
      const by = h * (0.22 + rng() * 0.54)
      const cloudRgb = i % 4 === 0 ? '250,168,104' : i % 4 === 1 ? '188,38,28' : i % 4 === 2 ? '125,72,170' : '50,145,164'
      blob(bx, by, w * (0.16 + rng() * 0.15), tiny * (0.012 + rng() * 0.02), -0.4 + rng() * 0.8, cloudRgb, 0.04 + rng() * 0.055)
    }

    /* 收束边角，还画面一个深色的“静”字 */
    x.globalCompositeOperation = 'source-over'
    const vg = x.createRadialGradient(w * 0.5, h * 0.53, tiny * 0.12, w * 0.5, h * 0.53, Math.max(w, h) * 0.78)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(0.62, 'rgba(0,0,0,.16)')
    vg.addColorStop(1, 'rgba(0,0,0,.68)')
    x.fillStyle = vg
    x.fillRect(0, 0, w, h)

    /* 顶部压暗一点，给标题与导航留出呼吸 */
    const top = x.createLinearGradient(0, 0, 0, h * 0.36)
    top.addColorStop(0, 'rgba(5,3,5,.70)')
    top.addColorStop(0.45, 'rgba(5,3,5,.28)')
    top.addColorStop(1, 'rgba(5,3,5,0)')
    x.fillStyle = top
    x.fillRect(0, 0, w, h * 0.36)

    bgCanvas = c
  }

  function buildStars() {
    const rng = mulberry32(20261217)
    const count = Math.round(clamp((state.w * state.h) / 4200, 140, 430))
    const colors = buildStarColors()
    const pool = [colors.ivory, colors.ivory, colors.ivory, colors.gold, colors.gold, colors.ember, colors.cyan, colors.white]
    const arr: GateStar[] = []
    for (let i = 0; i < count; i++) {
      const size = 0.32 + Math.pow(rng(), 2.7) * 1.55
      arr.push({
        x: rng() * state.w,
        y: rng() * state.h,
        r: size,
        color: pool[Math.floor(rng() * pool.length)],
        a: 0.24 + rng() * 0.62,
        phase: rng() * TAU,
        speed: 0.35 + rng() * 0.9,
      })
    }
    state.stars = arr
  }

  function buildDustSprites() {
    dustSprites = DUST_COLORS.map(rgb => {
      const c = document.createElement('canvas')
      c.width = 64
      c.height = 64
      const g = c.getContext('2d')
      if (g) {
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
        gr.addColorStop(0, 'rgba(255,250,236,1)')
        gr.addColorStop(0.12, 'rgba(' + rgb + ',.96)')
        gr.addColorStop(0.34, 'rgba(' + rgb + ',.42)')
        gr.addColorStop(0.68, 'rgba(' + rgb + ',.08)')
        gr.addColorStop(1, 'rgba(' + rgb + ',0)')
        g.fillStyle = gr
        g.fillRect(0, 0, 64, 64)
      }
      return c
    })
  }

  function buildCoreGlow() {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 256
    const g = c.getContext('2d')
    if (!g) return
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
    gr.addColorStop(0, 'rgba(255,246,223,.96)')
    gr.addColorStop(0.07, 'rgba(255,206,144,.76)')
    gr.addColorStop(0.21, 'rgba(246,118,68,.42)')
    gr.addColorStop(0.45, 'rgba(169,39,30,.24)')
    gr.addColorStop(0.72, 'rgba(73,16,25,.11)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 256, 256)
    coreGlow = c
  }

  /* ---------- 粒子生成：四臂 × 四轨 + 双环核区 + 外缘星珠 ---------- */
  function armTheta(r: number, arm: number, laneUnits?: number): number {
    return (arm * TAU) / ARMS + SPRING_PHASE + TWIST * Math.log(r / ARM_START) + (laneUnits || 0) / r
  }

  function buildParticles() {
    const rng = mulberry32(20261216)
    const mobile = state.w < 760
    const rows = mobile ? ROWS_MOBILE : ROWS_DESKTOP
    const baseR = mobile ? 0.028 : 0.019
    const arr: GateParticle[] = []
    let seq = 0

    function add(
      r: number,
      theta: number,
      y: number,
      sizeFactor: number,
      meta: { role: GateParticleRole; arm?: number; lane?: number; row?: number },
    ) {
      /* 前 36 枚依次用完所有作品，保证每一张馆藏都在星盘上出现 */
      const itemIdx = seq < items.length ? seq : pickWeighted(rng, weights)
      seq++
      const size = baseR * (sizeFactor || 1) * (0.94 + rng() * 0.14)
      arr.push({
        id: arr.length,
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        r: size,
        item: itemIdx,
        alpha: 0.9 + rng() * 0.1,
        phase: rng() * TAU,
        speed: 0.4 + rng() * 0.6,
        ...meta,
      })
    }

    /* 1. 核心小星团：8 枚 */
    for (let i = 0; i < CORE_COUNT; i++) {
      const r = 0.035 + ((i + 0.5) / CORE_COUNT) * 0.045
      add(r, (i * TAU) / CORE_COUNT + 0.16, gauss(rng) * 0.006, 0.88, { role: 'core' })
    }
    /* 2. 内环：10 枚，等距成一圈 */
    for (let i = 0; i < INNER_COUNT; i++) {
      add(0.105, (i * TAU) / INNER_COUNT + 0.1, gauss(rng) * 0.007, 0.9, { role: 'inner' })
    }
    /* 3. 中环：18 枚，等距成一圈 */
    for (let i = 0; i < MIDDLE_COUNT; i++) {
      add(0.182, (i * TAU) / MIDDLE_COUNT - 0.05, gauss(rng) * 0.007, 0.94, { role: 'middle' })
    }
    /* 4. 四条主旋臂：每条臂 4 条平行轨道，每条 21(桌面)/14(手机) 枚，等弧长步进 */
    for (let arm = 0; arm < ARMS; arm++) {
      for (let lane = 0; lane < LANES; lane++) {
        for (let row = 0; row < rows; row++) {
          const t = row / (rows - 1)
          let r = ARM_START + (ARM_END - ARM_START) * t
          r += gauss(rng) * 0.004
          const th = armTheta(r, arm, LANE_UNITS[lane]) + gauss(rng) * 0.006
          const y = gauss(rng) * 0.0065
          add(r, th, y, 1, { role: 'arm', arm, lane, row })
        }
      }
    }
    /* 5. 臂尖星珠：四条臂末端各 4 枚，向外甩出一段星尾 */
    for (let arm = 0; arm < ARMS; arm++) {
      for (let k = 0; k < TIPS_PER_ARM; k++) {
        const r = ARM_END + 0.035 + 0.055 * (k % 2)
        const th = armTheta(ARM_END, arm, 0) + 0.04 + (k / 3) * 0.16 + (k % 2 ? 0.035 : 0)
        add(r, th, gauss(rng) * 0.008, 1.02, { role: 'tip', arm })
      }
    }
    state.particles = arr
  }

  function buildDust() {
    const rng = mulberry32(16612026)
    const mobile = state.w < 760
    const lanes = mobile ? 6 : 9
    const steps = mobile ? 14 : 24
    const span = 0.066
    const arr: GateDust[] = []

    /* 沿四条旋臂铺满细碎星尘，让臂像由光组成的河 */
    for (let arm = 0; arm < ARMS; arm++) {
      for (let l = 0; l < lanes; l++) {
        const laneOff = -span + (l / (lanes - 1)) * span * 2
        for (let i = 0; i < steps; i++) {
          const t = (i + 0.5) / steps
          let r = ARM_START * 0.95 + (ARM_END + 0.07 - ARM_START * 0.95) * t
          r += gauss(rng) * 0.005
          const theta = armTheta(r, arm, laneOff) + gauss(rng) * 0.012
          arr.push({
            x: Math.cos(theta) * r,
            y: gauss(rng) * 0.008,
            z: Math.sin(theta) * r,
            size: 0.0014 + Math.pow(rng(), 2.4) * 0.0048,
            color: pickWeighted(rng, DUST_WEIGHTS),
            alpha: 0.28 + rng() * 0.52,
            phase: rng() * TAU,
            speed: 0.4 + rng() * 0.9,
          })
        }
      }
    }
    /* 外缘稀薄星尘：给旋臂留一层呼吸的光晕 */
    const haloCount = mobile ? 80 : 160
    for (let i = 0; i < haloCount; i++) {
      const theta = rng() * TAU
      const r = 1.04 + rng() * 0.08
      arr.push({
        x: Math.cos(theta) * r,
        y: gauss(rng) * 0.012,
        z: Math.sin(theta) * r,
        size: 0.0012 + Math.pow(rng(), 2.6) * 0.0032,
        color: pickWeighted(rng, DUST_WEIGHTS),
        alpha: 0.18 + rng() * 0.36,
        phase: rng() * TAU,
        speed: 0.35 + rng() * 0.7,
      })
    }
    state.dust = arr
  }

  /* ---------- 悬停 / 键盘聚焦 ---------- */
  let hoverNotice: HoverNotice | null = null
  let suppressFocusOnPointer = false
  let focusPickPending = false

  function clearHoverState() {
    state.hoverId = -1
    state.hoverItem = null
    state.hoverSource = null
    canvas.classList.remove('is-hovering-particle')
    if (hoverNotice) {
      hoverNotice = null
      opts.onHover?.(null)
    }
  }

  function findHit(x: number, y: number): GateProjected | null {
    const pj = state.projected
    for (let i = pj.length - 1; i >= 0; i--) {
      const q = pj[i]
      const dx = x - q.sx
      const dy = y - q.sy
      const rr = q.sr * 1.05 + 2
      if (dx * dx + dy * dy <= rr * rr) return q
    }
    return null
  }

  function syncHover() {
    const pj = state.projected
    const pointerEligible = !!state.lastMouse && state.pointers.size === 0 && !state.dragging
    let hit: GateProjected | null = null
    let source: 'pointer' | 'keyboard' | null = null
    let px = 0
    let py = 0
    if (pointerEligible && state.lastMouse) {
      hit = findHit(state.lastMouse.x, state.lastMouse.y)
      if (hit) {
        source = 'pointer'
        px = state.lastMouse.x
        py = state.lastMouse.y
      }
    }
    if (!hit && state.focusId >= 0 && state.pointers.size === 0 && !state.dragging) {
      for (let i = 0; i < pj.length; i++) {
        if (pj[i].p.id === state.focusId) {
          hit = pj[i]
          source = 'keyboard'
          px = hit.sx
          py = hit.sy
          break
        }
      }
    }
    const newId = hit ? hit.p.id : -1
    const newItem = hit ? items[hit.p.item] : null
    if (newId !== state.hoverId || source !== state.hoverSource || newItem !== state.hoverItem) {
      state.hoverId = newId
      state.hoverSource = source
      state.hoverItem = newItem
      canvas.classList.toggle('is-hovering-particle', source === 'pointer')
    }
    if (!hit || !source) {
      if (hoverNotice) {
        hoverNotice = null
        opts.onHover?.(null)
      }
      return
    }
    const n = hoverNotice
    const moved = !n || n.id !== newId || n.source !== source || Math.abs(n.x - px) > 0.75 || Math.abs(n.y - py) > 0.75
    if (moved) {
      hoverNotice = { id: newId, x: px, y: py, source }
      opts.onHover?.({ item: items[hit.p.item], x: px, y: py, source })
    }
  }

  function pickFocusParticle(): number {
    const pj = state.projected
    if (!pj.length) return -1
    let best = -1
    let bestD = Number.POSITIVE_INFINITY
    for (let i = 0; i < pj.length; i++) {
      const q = pj[i]
      if (q.sx < 16 || q.sy < 16 || q.sx > state.w - 16 || q.sy > state.h - 16) continue
      const dx = q.sx - state.cx
      const dy = q.sy - state.cy
      const d = dx * dx + dy * dy
      if (d < bestD) {
        bestD = d
        best = q.p.id
      }
    }
    if (best < 0) {
      for (let i = 0; i < pj.length; i++) {
        const q = pj[i]
        const dx = q.sx - state.cx
        const dy = q.sy - state.cy
        const d = dx * dx + dy * dy
        if (d < bestD) {
          bestD = d
          best = q.p.id
        }
      }
    }
    return best
  }

  function activateFocusPick(announce: boolean) {
    if (state.focusId >= 0) return
    const id = pickFocusParticle()
    if (id < 0) {
      focusPickPending = true
      return
    }
    focusPickPending = false
    state.focusId = id
    const q = state.projected.find(r => r.p.id === id)
    state.focusItem = q ? items[q.p.item] : null
    syncHover()
    if (announce && state.focusItem) {
      opts.onAnnounce?.('已聚焦星粒：' + state.focusItem.title + '，' + state.focusItem.meta + '。方向键旋转，加减号缩放。')
    }
  }

  /* ---------- 布局 ---------- */
  function setLayout() {
    const w = Math.max(320, Math.round(window.innerWidth))
    const h = Math.max(360, Math.round(window.innerHeight))
    const hadLayout = state.w > 0
    const oldBase = state.baseScale || 1
    const wasMobile = state.isMobile

    state.w = w
    state.h = h
    state.dpr = Math.min(window.devicePixelRatio || 1, 2)
    state.isMobile = w < 760
    state.zoomMax = state.isMobile ? 8 : 6.2
    state.zoomMin = ZOOM_MIN
    state.zoomTarget = clamp(state.zoomTarget, state.zoomMin, state.zoomMax)
    state.zoom = clamp(state.zoom, state.zoomMin, state.zoomMax)
    state.cx = w * 0.5
    state.cy = h * (state.isMobile ? 0.555 : 0.595)
    /* 四旋臂尽量横向铺满：桌面放大到 0.44w，手机约 0.49w，由高度兜底 */
    state.baseScale = state.isMobile ? Math.min(w * 0.49, h * 0.34) : Math.min(w * 0.44, h * 0.76)
    if (!hadLayout || wasMobile !== state.isMobile) {
      state.pitch = state.isMobile ? PITCH_MOBILE : PITCH0
      state.yaw = YAW0
      state.roll = ROLL0
    }

    if (hadLayout) {
      const k = state.baseScale / oldBase
      state.panX *= k
      state.panY *= k
      state.panXTarget *= k
      state.panYTarget *= k
    }

    canvas.width = Math.max(1, Math.round(w * state.dpr))
    canvas.height = Math.max(1, Math.round(h * state.dpr))
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0)

    buildBackground()
    buildStars()
    buildParticles()
    buildDust()
    clampPanTargets()

    state.projected = []
    state.focusId = -1
    state.focusItem = null
    state.pickedId = -1
    state.pickedSlug = null
    focusPickPending = false
    clearHoverState()
    opts.onParticlesChange?.(state.particles.length)
  }

  /* ---------- 视角与缩放 ---------- */
  function clampPanTargets() {
    const maxPan = state.baseScale * state.zoomTarget * 0.96
    const d = Math.hypot(state.panXTarget, state.panYTarget)
    if (d > maxPan) {
      const k = maxPan / d
      state.panXTarget *= k
      state.panYTarget *= k
    }
  }

  function clampPanCurrent() {
    const maxPan = state.baseScale * state.zoom * 0.96
    const d = Math.hypot(state.panX, state.panY)
    if (d > maxPan) {
      const k = maxPan / d
      state.panX *= k
      state.panY *= k
    }
  }

  function zoomAt(x: number, y: number, factor: number): boolean {
    const old = state.zoomTarget
    const next = clamp(old * factor, state.zoomMin, state.zoomMax)
    if (Math.abs(next - old) < 0.0005) return false
    const k = next / old
    state.panXTarget = state.panXTarget * k + (x - state.cx) * (1 - k)
    state.panYTarget = state.panYTarget * k + (y - state.cy) * (1 - k)
    state.zoomTarget = next
    clampPanTargets()
    notifyView()
    return true
  }

  function zoomBy(factor: number): boolean {
    return zoomAt(state.cx, state.cy, factor)
  }

  function resetView() {
    state.yaw = YAW0
    state.pitch = state.isMobile ? PITCH_MOBILE : PITCH0
    state.roll = ROLL0
    state.yawVel = 0
    state.pitchVel = 0
    /* 复位是「回到初始视角」：缩放/平移直接归位（不等缓动），
       这样读取诊断的 E2E 与用户看到的结果完全一致。 */
    state.zoomTarget = 1
    state.zoom = 1
    state.panXTarget = 0
    state.panYTarget = 0
    state.panX = 0
    state.panY = 0
    state.pinch = null
    notifyView()
    announce('已复位星盘视角，缩放 1.0 倍')
  }

  function setZoom(z: number) {
    const next = clamp(z, state.zoomMin, state.zoomMax)
    if (Math.abs(next - state.zoomTarget) < 0.001) return
    /* 以画布中心为锚 */
    const k = next / state.zoomTarget
    state.panXTarget *= k
    state.panYTarget *= k
    state.zoomTarget = next
    clampPanTargets()
    notifyView()
  }

  function modeFor(z: number): GateZoomMode {
    if (z < 1.45) return '全景观测'
    if (z < 3.0) return '星系漫游'
    return '星粒细节'
  }

  function notifyView() {
    const mode = modeFor(state.zoom)
    state.mode = mode
    state.lastReportZoom = state.zoom
    state.lastReportTarget = state.zoomTarget
    state.lastReportMode = mode
    opts.onViewChange?.({
      zoom: state.zoom,
      zoomTarget: state.zoomTarget,
      mode,
      min: state.zoomMin,
      max: state.zoomMax,
    })
  }

  function announceZoomTarget() {
    const z = state.zoomTarget
    announce('缩放 ' + z.toFixed(1) + ' 倍，' + modeFor(z))
  }

  function setSpinning(value: boolean) {
    state.spinning = !!value
    opts.onSpinChange?.(state.spinning)
    announce(state.spinning ? '星盘恢复公转' : '星盘已暂停公转')
  }

  function toggleSpin(): boolean {
    setSpinning(!state.spinning)
    return state.spinning
  }

  function announce(message: string) {
    opts.onAnnounce?.(message)
  }

  /* ---------- 指针：拖动 / 双指 / 点按 / 悬停 ---------- */
  let gesture: Gesture | null = null

  function pointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (state.pointers.size >= 2) return
    /* 指针交互接管：收起键盘聚焦 tooltip */
    focusPickPending = false
    state.focusId = -1
    state.focusItem = null
    suppressFocusOnPointer = true
    try {
      canvas.focus({ preventScroll: true })
    } catch {
      /* 忽略 */
    }
    window.setTimeout(() => {
      suppressFocusOnPointer = false
    }, 0)
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      /* 忽略 */
    }
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    state.lastMouse = null
    clearHoverState()

    if (state.pointers.size === 1) {
      state.dragging = true
      state.pinch = null
      state.yawVel = 0
      state.pitchVel = 0
      canvas.classList.add('is-dragging')
      const t = performance.now()
      gesture = {
        x: e.clientX,
        y: e.clientY,
        t,
        moved: 0,
        multi: false,
        lastMoveT: t,
        lastX: e.clientX,
        lastY: e.clientY,
      }
    } else {
      state.dragging = false
      state.pinch = null
      state.yawVel = 0
      state.pitchVel = 0
      canvas.classList.remove('is-dragging')
      if (gesture) gesture.multi = true
    }
  }

  function pointerMove(e: PointerEvent) {
    if (!state.pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && state.pointers.size === 0) {
        state.lastMouse = { x: e.clientX, y: e.clientY }
        syncHover()
      }
      return
    }
    const prev = state.pointers.get(e.pointerId)
    if (!prev) return
    const now = performance.now()
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (state.pointers.size >= 2) {
      const pts = Array.from(state.pointers.values())
      const a = pts[0]
      const b = pts[1]
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      if (!state.pinch) {
        state.pinch = { dist, mx, my }
      } else {
        const factor = dist / state.pinch.dist
        if (Math.abs(factor - 1) > 0.0015) zoomAt(mx, my, factor)
        state.panXTarget += mx - state.pinch.mx
        state.panYTarget += my - state.pinch.my
        clampPanTargets()
        state.pinch = { dist, mx, my }
      }
      return
    }

    if (!state.dragging) return
    const dx = e.clientX - prev.x
    const dy = e.clientY - prev.y
    const dt = Math.max(0.008, (now - (gesture ? gesture.lastMoveT : now - 16)) / 1000)
    if (gesture) {
      gesture.moved = Math.max(gesture.moved, Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y))
    }
    state.yaw += dx * 0.0055
    state.pitch = clamp(state.pitch + dy * 0.0037, 0.14, 1.1)
    state.yawVel = lerp(state.yawVel, clamp((dx * 0.0055) / dt, -6, 6), 0.38)
    state.pitchVel = lerp(state.pitchVel, clamp((dy * 0.0037) / dt, -3, 3), 0.38)
    if (gesture) {
      gesture.lastMoveT = now
      gesture.lastX = e.clientX
      gesture.lastY = e.clientY
    }
  }

  function pointerUp(e: PointerEvent, canceled: boolean) {
    if (!state.pointers.has(e.pointerId)) return
    state.pointers.delete(e.pointerId)

    if (state.pointers.size === 1) {
      state.pinch = null
      state.dragging = true
      state.yawVel = 0
      state.pitchVel = 0
      canvas.classList.add('is-dragging')
      /* 双指松开一指后，把单指拖动的时钟/位置重新归零，避免一次跳帧 */
      if (gesture) {
        gesture.lastMoveT = performance.now()
        const rest = Array.from(state.pointers.values())[0]
        gesture.lastX = rest.x
        gesture.lastY = rest.y
      }
      return
    }
    if (state.pointers.size > 1) return

    /* 最后一个指针抬起：清理，并判断是不是一次轻点 */
    state.dragging = false
    state.pinch = null
    canvas.classList.remove('is-dragging')
    const g = gesture
    gesture = null
    if (!canceled && g && !g.multi && g.moved < 7 && performance.now() - g.t < 620) {
      const hit = findHit(e.clientX, e.clientY)
      if (hit) {
        state.pickedId = hit.p.id
        state.pickedSlug = items[hit.p.item].slug
        zoomAt(e.clientX, e.clientY, 1.5)
      }
    }
    if (e.pointerType === 'mouse') {
      state.lastMouse = { x: e.clientX, y: e.clientY }
      syncHover()
    }
  }

  function pointerLeave(e: PointerEvent) {
    if (e.pointerType === 'mouse' && state.pointers.size === 0) {
      state.lastMouse = null
      syncHover()
    }
  }

  function cancelGestures() {
    state.pointers.clear()
    state.dragging = false
    state.pinch = null
    state.yawVel = 0
    state.pitchVel = 0
    gesture = null
    canvas.classList.remove('is-dragging')
    syncHover()
  }

  function onCanvasFocus() {
    if (suppressFocusOnPointer) return
    if (state.pointers.size > 0 || state.dragging) return
    activateFocusPick(true)
  }

  function onCanvasBlur() {
    focusPickPending = false
    state.focusId = -1
    state.focusItem = null
    syncHover()
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault()
    if (state.pointers.size > 0) return
    let delta = e.deltaY
    if (e.deltaMode === 1) delta *= 16
    else if (e.deltaMode === 2) delta *= 400
    const rate = e.ctrlKey ? 0.0042 : 0.0019
    const factor = Math.exp(-clamp(delta, -260, 260) * rate)
    zoomAt(e.clientX, e.clientY, factor)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    let handled = true
    const key = e.key
    if (key === 'ArrowLeft') state.yaw -= 0.12
    else if (key === 'ArrowRight') state.yaw += 0.12
    else if (key === 'ArrowUp') state.pitch = clamp(state.pitch + 0.06, 0.14, 1.1)
    else if (key === 'ArrowDown') state.pitch = clamp(state.pitch - 0.06, 0.14, 1.1)
    else if (key === '+' || key === '=') {
      zoomBy(1.2)
      announceZoomTarget()
    } else if (key === '-' || key === '_') {
      zoomBy(1 / 1.2)
      announceZoomTarget()
    } else if (key === '0') resetView()
    else if (key === ' ' || key === 'Spacebar') toggleSpin()
    else handled = false
    if (!handled) return
    e.preventDefault()
    /* 键盘开始操作星盘时，若还没有聚焦星粒，就选中一颗并显示提示 */
    if (state.focusId < 0) activateFocusPick(false)
    else syncHover()
  }

  /* ---------- 每帧更新 ---------- */
  function advance(dt: number) {
    /* 惯性 && 缓慢公转：悬停/聚焦在星粒上时暂停，方便看清 */
    if (!state.dragging && state.pointers.size === 0) {
      if (state.spinning && state.hoverId < 0) {
        const slow = state.zoom > 2.2 ? 0.25 : 1
        state.yaw += dt * 0.038 * slow
      }
      state.yaw += state.yawVel * dt
      state.yawVel *= Math.exp(-dt * 2.8)
      state.pitch = clamp(state.pitch + state.pitchVel * dt, 0.14, 1.1)
      state.pitchVel *= Math.exp(-dt * 3.4)
    }

    const ek = 1 - Math.exp(-dt * 11)
    state.zoom += (state.zoomTarget - state.zoom) * ek
    state.panX += (state.panXTarget - state.panX) * ek
    state.panY += (state.panYTarget - state.panY) * ek
    if (Math.abs(state.zoom - state.zoomTarget) < 0.0004) state.zoom = state.zoomTarget
    if (Math.abs(state.panX - state.panXTarget) < 0.05) state.panX = state.panXTarget
    if (Math.abs(state.panY - state.panYTarget) < 0.05) state.panY = state.panYTarget
    clampPanCurrent()

    const mode = modeFor(state.zoom)
    const zoomMoved = Math.abs(state.zoom - state.lastReportZoom) > 0.004
    const targetMoved = Math.abs(state.zoomTarget - state.lastReportTarget) > 0.002
    if (zoomMoved || targetMoved || mode !== state.lastReportMode) {
      notifyView()
    }
  }

  /* ---------- 绘制 ---------- */
  function drawStars(time: number) {
    for (let i = 0; i < state.stars.length; i++) {
      const s = state.stars[i]
      const a = s.a * (0.68 + 0.32 * Math.sin(time * s.speed + s.phase))
      ctx.globalAlpha = a
      ctx.fillStyle = 'rgb(' + s.color + ')'
      ctx.beginPath()
      ctx.arc(s.x, s.y, s.r, 0, TAU)
      ctx.fill()
    }
  }

  function render(time: number) {
    const w = state.w
    const h = state.h
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'

    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, w, h)
    else {
      ctx.fillStyle = '#050305'
      ctx.fillRect(0, 0, w, h)
    }

    const cosY = Math.cos(state.yaw)
    const sinY = Math.sin(state.yaw)
    const cosP = Math.cos(state.pitch)
    const sinP = Math.sin(state.pitch)
    const cosR = Math.cos(state.roll)
    const sinR = Math.sin(state.roll)
    const s = state.baseScale * state.zoom
    const ox = state.cx + state.panX
    const oy = state.cy + state.panY
    const proj = { sx: 0, sy: 0, depth: 0, scale: 1 }

    function project(x: number, y: number, z: number) {
      const x1 = x * cosY - z * sinY
      const z1 = x * sinY + z * cosY
      const y2 = z1 * sinP - y * cosP
      const z2 = z1 * cosP + y * sinP
      const f = CAMERA_DISTANCE / (CAMERA_DISTANCE - z2)
      proj.sx = ox + (x1 * cosR - y2 * sinR) * s * f
      proj.sy = oy + (x1 * sinR + y2 * cosR) * s * f
      proj.depth = z2
      proj.scale = s * f
      return proj
    }

    ctx.globalCompositeOperation = 'lighter'
    drawStars(time)

    /* —— 四条主旋臂的“河道”：一条极细的金线把每条旋臂串起来 —— */
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = 'rgba(255, 168, 102, .48)'
    ctx.shadowBlur = 12
    ctx.strokeStyle = 'rgba(255, 214, 164, .17)'
    ctx.lineWidth = 1.1
    for (let arm = 0; arm < ARMS; arm++) {
      ctx.beginPath()
      for (let j = 0; j <= 48; j++) {
        const t = j / 48
        const r = ARM_START - 0.015 + (ARM_END - ARM_START + 0.05) * t
        const th = armTheta(r, arm, 0)
        project(Math.cos(th) * r, 0, Math.sin(th) * r)
        if (j === 0) ctx.moveTo(proj.sx, proj.sy)
        else ctx.lineTo(proj.sx, proj.sy)
      }
      ctx.stroke()
    }
    ctx.restore()

    /* —— 星盘外的浑天仪轨道：两道细金线 + 二十八宿刻度 —— */
    const ringAlpha = clamp(1.18 - state.zoom * 0.055, 0.55, 1)
    ctx.lineCap = 'butt'
    for (let ring = 0; ring < 2; ring++) {
      const rr = ring === 0 ? 1.12 : 1.24
      ctx.beginPath()
      for (let j = 0; j <= 150; j++) {
        const ang = (j / 150) * TAU
        project(Math.cos(ang) * rr, 0, Math.sin(ang) * rr)
        if (j === 0) ctx.moveTo(proj.sx, proj.sy)
        else ctx.lineTo(proj.sx, proj.sy)
      }
      ctx.setLineDash(ring === 0 ? [] : [1.5, 7])
      ctx.lineWidth = ring === 0 ? 1 : 1.1
      ctx.strokeStyle = 'rgba(235,201,138,' + (ring === 0 ? 0.2 : 0.31) * ringAlpha + ')'
      ctx.stroke()
    }
    ctx.setLineDash([])

    /* 二十八宿：沿外环等距排开的刻度，给“星盘”一点古天文的秩序 */
    ctx.strokeStyle = 'rgba(235,201,138,' + 0.34 * ringAlpha + ')'
    ctx.lineWidth = 1
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * TAU + 0.06
      const r0 = 1.24
      const r1 = r0 + (i % 7 === 0 ? 0.03 : 0.016)
      project(Math.cos(ang) * r0, 0, Math.sin(ang) * r0)
      const ax = proj.sx
      const ay = proj.sy
      project(Math.cos(ang) * r1, 0, Math.sin(ang) * r1)
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(proj.sx, proj.sy)
      ctx.stroke()
    }

    /* 巡行的小星，是星盘上会呼吸的标点 */
    for (let k = 0; k < 2; k++) {
      const ang = time * (k === 0 ? 0.11 : -0.075) + k * 2.1
      const rr = k === 0 ? 1.24 : 1.12
      project(Math.cos(ang) * rr, 0, Math.sin(ang) * rr)
      ctx.globalAlpha = 0.9 * ringAlpha
      ctx.fillStyle = k === 0 ? 'rgba(255,238,206,1)' : 'rgba(255,163,122,.9)'
      ctx.shadowColor = k === 0 ? 'rgba(255,194,120,.95)' : 'rgba(241,89,56,.9)'
      ctx.shadowBlur = 16
      ctx.beginPath()
      ctx.arc(proj.sx, proj.sy, k === 0 ? 1.6 : 1.25, 0, TAU)
      ctx.fill()
    }
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1

    /* —— 核球的光 —— */
    if (coreGlow) {
      const coreSize = Math.max(state.baseScale * state.zoom * 0.98, 110)
      const coreAlpha = clamp(1.06 - state.zoom * 0.1, 0.28, 0.94)
      ctx.globalAlpha = coreAlpha
      ctx.drawImage(coreGlow, ox - coreSize / 2, oy - coreSize / 2, coreSize, coreSize)
      ctx.globalAlpha = 1

      /* 银心星芒：沿盘面拉长的一道金色十字光 */
      const flare = state.baseScale * state.zoom
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.translate(ox, oy)
      ctx.rotate(state.roll - 0.04)
      for (let k = 0; k < 2; k++) {
        ctx.save()
        ctx.rotate(k === 0 ? 0 : Math.PI / 2)
        const fg = ctx.createLinearGradient(-flare * 0.34, 0, flare * 0.34, 0)
        fg.addColorStop(0, 'rgba(255,205,140,0)')
        fg.addColorStop(0.5, 'rgba(255,238,208,' + (0.5 * coreAlpha).toFixed(3) + ')')
        fg.addColorStop(1, 'rgba(255,205,140,0)')
        ctx.strokeStyle = fg
        ctx.lineWidth = k === 0 ? 1.5 : 1
        ctx.beginPath()
        ctx.moveTo(-flare * 0.34, 0)
        ctx.lineTo(flare * 0.34, 0)
        ctx.stroke()
        ctx.restore()
      }
      ctx.restore()
    }

    /* —— 星尘：跟着旋臂走的小光屑 —— */
    for (let i = 0; i < state.dust.length; i++) {
      const d = state.dust[i]
      project(d.x, d.y, d.z)
      const sr = d.size * proj.scale
      if (sr < 0.1) continue
      if (proj.sx < -sr * 2 || proj.sx > w + sr * 2 || proj.sy < -sr * 2 || proj.sy > h + sr * 2) continue
      const a = clamp(d.alpha * (0.68 + 0.32 * Math.sin(time * d.speed + d.phase)), 0, 1)
      ctx.globalAlpha = a * (0.7 + clamp((proj.depth + 1) * 0.16, 0, 0.32))
      const spr = dustSprites[d.color]
      if (spr) ctx.drawImage(spr, proj.sx - sr, proj.sy - sr, sr * 2, sr * 2)
    }
    ctx.globalAlpha = 1

    /* —— 图片粒子：真正的壁纸缩略图 —— */
    const pj: GateProjected[] = []
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i]
      project(p.x, p.y, p.z)
      const sr = p.r * proj.scale
      const half = sr * SPRITE_SCALE
      if (proj.sx + half < 0 || proj.sx - half > w || proj.sy + half < 0 || proj.sy - half > h) continue
      const tw = 0.94 + 0.06 * Math.sin(time * p.speed * 0.6 + p.phase)
      const depthA = 0.82 + clamp((proj.depth + 1) * 0.12, 0, 0.18)
      pj.push({
        p,
        sx: proj.sx,
        sy: proj.sy,
        depth: proj.depth,
        sr,
        half,
        alpha: clamp(p.alpha * tw * depthA, 0, 1),
      })
    }
    pj.sort((a, b) => a.depth - b.depth)
    state.projected = pj

    /* 命中 / 键盘聚焦 / 悬停提示都在投影更新后同步 */
    if (focusPickPending && state.focusId < 0 && pj.length) {
      focusPickPending = false
      activateFocusPick(true)
    }
    syncHover()

    ctx.globalCompositeOperation = 'source-over'
    for (let i = 0; i < pj.length; i++) {
      const q = pj[i]
      const sprite = sprites[q.p.item]
      if (!sprite) continue
      ctx.globalAlpha = q.alpha
      ctx.drawImage(sprite, q.sx - q.half, q.sy - q.half, q.half * 2, q.half * 2)
    }
    ctx.globalAlpha = 1

    /* 悬停 / 聚焦描边：金环亮起，但不遮挡画心 */
    if (state.hoverId >= 0) {
      let hq: GateProjected | null = null
      for (let i = 0; i < pj.length; i++) {
        if (pj[i].p.id === state.hoverId) {
          hq = pj[i]
          break
        }
      }
      if (hq) {
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        ctx.strokeStyle = 'rgba(255,234,198,.95)'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(hq.sx, hq.sy, hq.sr + 4, 0, TAU)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(235,201,138,.34)'
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.arc(hq.sx, hq.sy, hq.sr + 9, 0, TAU)
        ctx.stroke()
        ctx.restore()
      }
    }

    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  /* ---------- 主循环：页面不可见时暂停 rAF，可见时恢复 ---------- */
  let rafId = 0
  let lastFrame = 0

  function frame(now: number) {
    rafId = 0
    if (destroyed) {
      state.loopActive = false
      return
    }
    if (!lastFrame) lastFrame = now
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000))
    lastFrame = now
    advance(dt)
    render(now / 1000)
    if (!destroyed && !document.hidden) {
      rafId = requestAnimationFrame(frame)
      state.loopActive = true
    } else {
      state.loopActive = false
    }
  }

  function startLoop() {
    if (destroyed || rafId || document.hidden) return
    lastFrame = 0
    rafId = requestAnimationFrame(frame)
    state.loopActive = true
  }

  function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId)
    rafId = 0
    state.loopActive = false
  }

  function onVisibility() {
    if (document.hidden) {
      stopLoop()
    } else if (!destroyed) {
      lastFrame = 0
      startLoop()
    }
  }

  function onReduceChange(e: MediaQueryListEvent) {
    state.reducedMotion = e.matches
    if (e.matches && state.spinning) {
      state.spinning = false
      opts.onSpinChange?.(false)
    }
  }

  /* ---------- 事件绑定 ---------- */
  canvas.addEventListener('pointerdown', pointerDown)
  canvas.addEventListener('pointermove', pointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerCancel)
  canvas.addEventListener('lostpointercapture', onLostPointerCapture)
  canvas.addEventListener('pointerleave', pointerLeave)
  canvas.addEventListener('keydown', onKeyDown)
  canvas.addEventListener('focus', onCanvasFocus)
  canvas.addEventListener('blur', onCanvasBlur)
  window.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('blur', cancelGestures)
  window.addEventListener('resize', onResize)
  window.addEventListener('orientationchange', onResize)
  document.addEventListener('visibilitychange', onVisibility)
  if (reduceQuery) {
    if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onReduceChange)
    else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange as (this: MediaQueryList, ev: MediaQueryListEvent) => unknown)
  }

  function onPointerUp(e: PointerEvent) {
    pointerUp(e, false)
  }
  function onPointerCancel(e: PointerEvent) {
    pointerUp(e, true)
  }
  function onLostPointerCapture(e: PointerEvent) {
    if (state.pointers.has(e.pointerId)) pointerUp(e, true)
  }

  let resizeRaf = 0
  function onResize() {
    if (resizeRaf) return
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0
      if (destroyed) return
      setLayout()
      notifyView()
    })
  }

  /* ---------- 初始化 ---------- */
  buildDustSprites()
  buildCoreGlow()
  setLayout()
  state.spinning = !state.reducedMotion
  opts.onSpinChange?.(state.spinning)
  notifyView()
  startLoop()

  function destroy() {
    if (destroyed) return
    destroyed = true
    stopLoop()
    if (resizeRaf) cancelAnimationFrame(resizeRaf)
    resizeRaf = 0
    loadTimers.forEach(t => window.clearTimeout(t))
    loadTimers.clear()
    canvas.removeEventListener('pointerdown', pointerDown)
    canvas.removeEventListener('pointermove', pointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerCancel)
    canvas.removeEventListener('lostpointercapture', onLostPointerCapture)
    canvas.removeEventListener('pointerleave', pointerLeave)
    canvas.removeEventListener('keydown', onKeyDown)
    canvas.removeEventListener('focus', onCanvasFocus)
    canvas.removeEventListener('blur', onCanvasBlur)
    window.removeEventListener('wheel', onWheel)
    window.removeEventListener('blur', cancelGestures)
    window.removeEventListener('resize', onResize)
    window.removeEventListener('orientationchange', onResize)
    document.removeEventListener('visibilitychange', onVisibility)
    if (reduceQuery) {
      if (reduceQuery.removeEventListener) reduceQuery.removeEventListener('change', onReduceChange)
      else if (reduceQuery.removeListener) reduceQuery.removeListener(onReduceChange as (this: MediaQueryList, ev: MediaQueryListEvent) => unknown)
    }
    state.pointers.clear()
    state.dragging = false
    state.pinch = null
    gesture = null
    canvas.classList.remove('is-dragging', 'is-hovering-particle')
    state.hoverId = -1
    state.hoverItem = null
    state.hoverSource = null
    state.focusId = -1
    state.focusItem = null
    hoverNotice = null
    settleReady(false)
  }

  const api: FuguangGate = {
    canvas,
    items,
    state,
    ready,
    zoomIn: () => {
      zoomBy(1.24)
      announceZoomTarget()
    },
    zoomOut: () => {
      zoomBy(1 / 1.24)
      announceZoomTarget()
    },
    zoomAt,
    zoomTo: setZoom,
    resetView,
    setSpinning,
    toggleSpin,
    destroy,
  }

  /* spritesReady 被保留用于避免未处理 rejection；resolve 后即 ready */
  void spritesReady

  return api
}
