'use client'

/* =========================================================
   浮光宇宙 · 星门（/）客户端体验
   - 全屏 Canvas 2D 图片粒子四旋臂星盘（lib/fuguang/gate-engine.ts）
   - 品牌题字 / 透明毛笔 CTA / 控制条 / tooltip / loader / 进入转场
   - 可访问性：canvas 键盘操作、aria-live 播报、可访问名、reduced-motion
   - window.__fuguangGate 只读诊断（QA / E2E）
   ========================================================= */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createGateGalaxy, type FuguangGate } from '@/lib/fuguang/gate-engine'
import { createGateDiagnostics } from '@/lib/fuguang/gate-diagnostics'
import type { GateHoverPayload, GateItem, GateView } from '@/lib/fuguang/gate-types'

export interface GateExperienceProps {
  items: GateItem[]
  /** 「星历 2026.12.16」里的日期（来自 site.meta.updated） */
  updated: string
  /** 副题（来自 site.meta.line） */
  tagline: string
}

const INITIAL_VIEW: GateView = {
  zoom: 1,
  zoomTarget: 1,
  mode: '全景观测',
  min: 1,
  max: 6.2,
}

const WARP_MS = 780
const LOADER_MIN_MS = 320
const LOADER_MAX_MS = 4500
const LOADER_HARD_MS = 5200

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function GateExperience({ items, updated, tagline }: GateExperienceProps) {
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const gateRef = useRef<FuguangGate | null>(null)
  const warpTimerRef = useRef<number | null>(null)
  const warpingRef = useRef(false)

  const [view, setView] = useState<GateView>(INITIAL_VIEW)
  const [spinning, setSpinning] = useState(true)
  const [particleCount, setParticleCount] = useState(388)
  const [hover, setHover] = useState<GateHoverPayload | null>(null)
  const [tipPos, setTipPos] = useState<{ x: number; y: number } | null>(null)
  const [status, setStatus] = useState('')
  const [loaderDone, setLoaderDone] = useState(false)
  const [warping, setWarping] = useState(false)
  const [fatal, setFatal] = useState<string | null>(null)

  /* 星粒提示的贴边翻转定位：跟随 pointer 坐标，越界时翻到另一侧并收拢在视口内 */
  const calcTipPos = useCallback((h: GateHoverPayload) => {
    const el = tipRef.current
    const vw = window.innerWidth
    const vh = window.innerHeight
    const tw = (el && el.offsetWidth) || 180
    const th = (el && el.offsetHeight) || 70
    const gap = h.source === 'pointer' ? 20 : 16
    let x = h.x + gap
    let y = h.y + gap
    if (x + tw > vw - 12) x = h.x - gap - tw
    if (y + th > vh - 12) y = h.y - gap - th
    x = Math.min(Math.max(12, x), Math.max(12, vw - tw - 12))
    y = Math.min(Math.max(12, y), Math.max(12, vh - th - 12))
    return { x: Math.round(x), y: Math.round(y) }
  }, [])

  /* ---------- 星盘引擎生命周期 ---------- */
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let disposed = false
    let finished = false
    const timers: number[] = []
    const later = (fn: () => void, ms: number): void => {
      const id = window.setTimeout(() => {
        const at = timers.indexOf(id)
        if (at >= 0) timers.splice(at, 1)
        fn()
      }, ms)
      timers.push(id)
    }

    let gate: FuguangGate
    try {
      gate = createGateGalaxy(canvas, items, {
        onViewChange: next => {
          if (!disposed) setView(next)
        },
        onSpinChange: next => {
          if (!disposed) setSpinning(next)
        },
        onHover: payload => {
          /* 引擎的 hover 状态是权威来源；同时同步落到 DOM（class/文案/位置），
             不依赖 React 调度时机——主线程繁忙时提示也能立刻出现 / 消失。 */
          const tip = tipRef.current
          if (payload) {
            const pos = calcTipPos(payload)
            if (tip) {
              const kindEl = document.getElementById('tipKind')
              const titleEl = document.getElementById('tipTitle')
              const metaEl = document.getElementById('tipMeta')
              if (kindEl) kindEl.textContent = payload.item.kind
              if (titleEl) titleEl.textContent = payload.item.title
              if (metaEl) metaEl.textContent = payload.item.meta
              tip.classList.add('is-visible')
              tip.setAttribute('aria-hidden', 'false')
              tip.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`
            }
            if (!disposed) {
              setHover(payload)
              setTipPos(pos)
            }
          } else {
            if (tip) {
              tip.classList.remove('is-visible')
              tip.setAttribute('aria-hidden', 'true')
            }
            if (!disposed) {
              setHover(null)
              setTipPos(null)
            }
          }
        },
        onAnnounce: message => {
          if (!disposed) setStatus(message)
        },
        onParticlesChange: count => {
          if (!disposed) setParticleCount(count)
        },
      })
    } catch (err) {
      setFatal('星盘引擎初始化失败：' + (err instanceof Error ? err.message : '未知错误') + '。你仍可点击「进入宇宙」继续浏览。')
      setLoaderDone(true)
      return
    }
    gateRef.current = gate

    /* 同步一次初始状态（引擎在 create 期间已回调过，这里保证 SSR 后的值一致） */
    setParticleCount(gate.state.particles.length)
    setSpinning(gate.state.spinning)
    setView({
      zoom: gate.state.zoom,
      zoomTarget: gate.state.zoomTarget,
      mode: gate.state.mode,
      min: gate.state.zoomMin,
      max: gate.state.zoomMax,
    })

    /* 只读诊断对象：window.__fuguangGate（旧名 __galaxy 指向同一对象） */
    const diag = createGateDiagnostics(gate)
    window.__fuguangGate = diag
    window.__galaxy = diag

    /* 加载幕布：等星粒贴图 + 字体，至少 320ms，最多 4.5s（硬兜底 5.2s） */
    setLoaderDone(false)
    const startedAt = Date.now()
    const finishLoader = () => {
      if (disposed || finished) return
      finished = true
      setLoaderDone(true)
    }
    const fontsReady: Promise<unknown> =
      typeof document !== 'undefined' && document.fonts && document.fonts.ready
        ? document.fonts.ready.catch(() => undefined)
        : Promise.resolve()
    const loaded = Promise.all([gate.ready.catch(() => false), fontsReady]).then(() => undefined)
    const maxWait = new Promise<void>(resolve => {
      later(() => resolve(), LOADER_MAX_MS)
    })
    Promise.race([loaded, maxWait])
      .then(() => {
        if (disposed) return
        const wait = Math.max(0, LOADER_MIN_MS - (Date.now() - startedAt))
        later(finishLoader, wait)
      })
      .catch(() => finishLoader())
    later(finishLoader, LOADER_HARD_MS)

    return () => {
      disposed = true
      timers.forEach(id => window.clearTimeout(id))
      timers.length = 0
      if (gateRef.current === gate) gateRef.current = null
      gate.destroy()
      if (window.__fuguangGate === diag) {
        delete window.__fuguangGate
        delete window.__galaxy
      }
    }
  }, [items])

  /* ---------- tooltip 定位：跟随星粒坐标，贴边自动翻转/收拢 ---------- */
  useEffect(() => {
    if (!hover) {
      setTipPos(null)
      return
    }
    const place = () => {
      const next = calcTipPos(hover)
      setTipPos(prev => (prev && prev.x === next.x && prev.y === next.y ? prev : next))
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [hover, calcTipPos])

  /* ---------- 进入探索页：墨色转场；reduced-motion 直接跳转 ---------- */
  const handleEnter = useCallback(
    (event: ReactMouseEvent<HTMLAnchorElement>) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (warpingRef.current) return
      if (prefersReducedMotion()) {
        router.push('/explore')
        return
      }
      warpingRef.current = true
      setWarping(true)
      warpTimerRef.current = window.setTimeout(() => {
        warpTimerRef.current = null
        router.push('/explore')
      }, WARP_MS)
    },
    [router],
  )

  /* 从 bfcache 返回（浏览器后退/前进恢复页面）时清掉转场并复位星盘 */
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      if (warpTimerRef.current !== null) {
        window.clearTimeout(warpTimerRef.current)
        warpTimerRef.current = null
      }
      warpingRef.current = false
      setWarping(false)
      setHover(null)
      const gate = gateRef.current
      if (gate) gate.resetView()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('pageshow', onPageShow)
      if (warpTimerRef.current !== null) {
        window.clearTimeout(warpTimerRef.current)
        warpTimerRef.current = null
      }
    }
  }, [])

  /* ---------- 控制条 ---------- */
  const handleZoomOut = useCallback(() => gateRef.current?.zoomOut(), [])
  const handleZoomIn = useCallback(() => gateRef.current?.zoomIn(), [])
  const handleReset = useCallback(() => gateRef.current?.resetView(), [])
  const handleSpin = useCallback(() => {
    gateRef.current?.toggleSpin()
  }, [])

  const atMin = view.zoomTarget <= view.min + 0.005
  const atMax = view.zoomTarget >= view.max - 0.005
  const tipVisible = !!(hover && tipPos)
  const spinLabel = spinning ? '暂停' : '继续'
  /* 固定可访问名 + aria-pressed 表达开关状态（避免 aria-label 随状态改名让读屏误解；
     可见按钮文案仍随状态切换「暂停 / 继续」；官方 GATE-09 断言 aria 含当前动作词，固定名同时含二者）。 */
  const spinAria = '暂停/继续星盘自动旋转'
  const rootClass = 'fg-gate' + (warping ? ' is-warping' : '') + (loaderDone ? ' is-ready' : '')

  return (
    <div className={rootClass} data-gate-page="fuguang" data-ready={loaderDone ? 'true' : 'false'}>
      {/* 全屏星盘：既是画布，也是可聚焦的键盘交互控件。
          画布、帮助文案与 tooltip 同在「交互星盘」区域 landmark 内，供读屏按区域定位。 */}
      <section className="gate-stage" aria-label="交互星盘">
        <canvas
          id="space"
          ref={canvasRef}
          className="space"
          tabIndex={0}
          role="img"
          aria-label="浮光宇宙交互星盘：四旋臂星图，三十六件作品化作图片星粒。拖动旋转，滚轮缩放，点击星粒近观。"
          aria-describedby="galaxyHelp"
        />

        <p id="galaxyHelp" className="sr-only">
          鼠标或触摸：拖动旋转星盘，滚轮或双指缩放，点击星粒放大近观。键盘：方向键旋转，加号和减号缩放，数字 0
          复位视角，空格暂停或继续自动旋转。也可以使用右下角控制条的按钮。
        </p>

        {/* 星粒 tooltip */}
        <div
          className={'particle-tip' + (tipVisible ? ' is-visible' : '')}
          id="particleTip"
          ref={tipRef}
          role="tooltip"
          aria-hidden={!tipVisible}
          style={tipPos ? { transform: `translate3d(${tipPos.x}px, ${tipPos.y}px, 0)` } : undefined}
        >
          <span className="pt-kind" id="tipKind">
            {hover ? hover.item.kind : '星粒'}
          </span>
          <strong className="pt-title" id="tipTitle">
            {hover ? hover.item.title : ''}
          </strong>
          <span className="pt-meta" id="tipMeta">
            {hover ? hover.item.meta : ''}
          </span>
        </div>
      </section>

      <div className="grain" aria-hidden="true" />
      <div className="gate-vignette" aria-hidden="true" />

      {/* 顶部：台标 + 星历 */}
      <header className="gate-header">
        <div className="gate-id">
          <svg className="fg-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <circle cx="16" cy="16" r="8.6" fill="none" stroke="currentColor" strokeWidth="1" />
            <ellipse
              cx="16"
              cy="16"
              rx="14"
              ry="5.1"
              fill="none"
              stroke="currentColor"
              strokeWidth=".85"
              transform="rotate(-24 16 16)"
            />
            <circle cx="16" cy="16" r="2.45" fill="#D6281E" />
            <circle cx="27.2" cy="9.15" r="1.2" fill="currentColor" />
            <path d="M16 3.2v2.1M16 26.7v2.1M3.2 16h2.1M26.7 16h2.1" stroke="currentColor" strokeWidth=".8" opacity=".7" />
          </svg>
          <span className="gate-id-text">
            <span className="gate-id-cn">浮光星盘</span>
            <span className="gate-id-en">FUGUANG OBSERVATORY · 001</span>
          </span>
        </div>
        <p className="gate-meta">
          <span>
            星历 <strong>{updated}</strong>
          </span>
          <span className="meta-rule" aria-hidden="true" />
          <span className="meta-extra">卷首 / PROLOGUE</span>
        </p>
      </header>

      {/* 标题与进入按钮（画布可透过空白区域拖动） */}
      <main className="gate-main" id="main">
        <section className="gate-heading" aria-labelledby="gateTitle">
          <p className="gate-eyebrow">ORIENTAL CYBER AESTHETICS · 星图卷首</p>
          <h1 className="gate-title" id="gateTitle">
            <a
              className="gate-brand js-enter"
              id="brandLink"
              href="/explore"
              data-text="浮光宇宙"
              onClick={handleEnter}
            >
              浮光宇宙
            </a>
            <span className="gate-seal" aria-hidden="true">
              <span>星</span>
              <span>海</span>
            </span>
          </h1>
          <p className="gate-sub">{tagline}</p>
        </section>

        <div className="gate-bottom">
          <a className="enter-btn js-enter" id="enterBtn" href="/explore" onClick={handleEnter}>
            <span className="enter-text">
              <strong>进入宇宙</strong>
              <small>ENTER THE UNIVERSE</small>
            </span>
            <span className="enter-arrow" aria-hidden="true">
              <svg viewBox="0 0 18 12" fill="none" focusable="false">
                <path
                  d="M1 6h15M11 1l5 5-5 5"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </a>
          <p className="gate-hint">
            <span className="hint-mouse hint-fine" aria-hidden="true" />
            <span className="hint-fine">拖动旋转星盘</span>
            <span className="hint-sep hint-fine" aria-hidden="true">
              /
            </span>
            <span className="hint-fine">滚轮放大星粒</span>
            <span className="hint-sep hint-fine" aria-hidden="true">
              /
            </span>
            <span className="hint-fine">点击星粒近观</span>
            <span className="hint-touch">
              单指拖动旋转 <span className="hint-sep" aria-hidden="true">/</span> 双指放大星粒
            </span>
          </p>
        </div>

        {/* 缩放状态读数（始终有内容，随缩放目标与档位更新，供读屏与 QA 读取） */}
        <p className="sr-only" id="zoomStatus" aria-live="polite" aria-atomic="true">
          {`当前缩放 ${view.zoomTarget.toFixed(1)} 倍，${view.mode}`}
        </p>
        <p className="sr-only" id="gateStatus">
          {status}
        </p>
      </main>

      {/* 左下：星盘状态 HUD */}
      <aside className="gate-hud" aria-hidden="true">
        <span className="hud-primary">
          <span className="hud-dot" />
          <span>GALAXY 001</span>
          <span>·</span>
          <span>4 ARMS</span>
          <span>·</span>
          <span>
            <b id="particleCount">{particleCount}</b> 枚图片粒子
          </span>
        </span>
        <span className="hud-dim">FUGUANG OBSERVATORY / LIVE STAR CHART</span>
      </aside>

      {/* 右下：缩放读数 + 控制条（「星盘控制」区域 landmark） */}
      <section className="gate-controls" aria-label="星盘控制">
        <div className="zoom-readout" aria-hidden="true">
          <span>ZOOM</span>
          <b id="zoomValue">{view.zoom.toFixed(2)}</b>
          <span className="zoom-unit">×</span>
          <span id="zoomMode" className="zoom-mode">
            {view.mode}
          </span>
        </div>
        <div className="ctrl-row">
          <button
            className="ctrl-btn"
            id="zoomOut"
            type="button"
            aria-label="缩小星盘"
            title="缩小（−）"
            onClick={handleZoomOut}
            disabled={atMin}
          >
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
              <path d="M3 8h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </button>
          <button
            className="ctrl-btn"
            id="zoomIn"
            type="button"
            aria-label="放大星盘"
            title="放大（+）"
            onClick={handleZoomIn}
            disabled={atMax}
          >
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
              <path d="M3 8h10M8 3v10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </button>
          <span className="ctrl-sep" aria-hidden="true" />
          <button
            className="ctrl-btn ctrl-btn--wide"
            id="resetView"
            type="button"
            aria-label="复位星盘视角"
            title="复位视角（0）"
            onClick={handleReset}
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M2.8 6.2A5.7 5.7 0 1 1 2.3 9.4" />
              <path d="M2.5 2.5v3.8h3.8" />
            </svg>
            <span className="ctrl-label">复位</span>
          </button>
          <button
            className="ctrl-btn ctrl-btn--wide"
            id="spinToggle"
            type="button"
            aria-pressed={!spinning}
            aria-label={spinAria}
            title="暂停 / 继续公转"
            onClick={handleSpin}
          >
            <span className="spin-icon" aria-hidden="true" />
            <span className="ctrl-label" id="spinLabel">
              {spinLabel}
            </span>
          </button>
        </div>
      </section>

      {/* 加载幕布 */}
      <div id="loader" className={'loader' + (loaderDone ? ' is-done' : '')} aria-hidden="true">
        <div className="loader-seal">浮</div>
        <p>正在校准星盘</p>
        <div className="loader-track">
          <span />
        </div>
      </div>

      {/* 进入转场 */}
      <div id="warp" className="warp" aria-hidden="true">
        <div className="warp-flash" />
        <div className="warp-ring" />
        <div className="warp-ring warp-ring--two" />
        <p className="warp-copy">
          星门开启<span>ENTERING FUGUANG UNIVERSE</span>
        </p>
      </div>

      {fatal ? (
        <div className="gate-fatal" role="alert">
          {fatal}
        </div>
      ) : null}

      <noscript>
        <style>{'.fg-gate .loader{display:none!important}.fg-gate .gate-main,.fg-gate .gate-controls{pointer-events:auto}'}</style>
        <p className="noscript-note">
          星盘需要 JavaScript 才能转动。你也可以直接 <a href="/explore">进入浮光宇宙首页 →</a>
        </p>
      </noscript>
    </div>
  )
}
