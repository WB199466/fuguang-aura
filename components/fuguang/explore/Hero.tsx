'use client'

import { useEffect, useState, type FormEvent } from 'react'
import {
  categories,
  categoryMap,
  devices,
  formatCount,
  getWork,
  site,
  works,
} from '@/lib/fuguang/data'
import type { DeviceId, Work } from '@/lib/fuguang/types'
import { DEVICE_COUNTS, LEGACY_COUNT, QUERY_MAX_LENGTH, TOTAL_WORKS } from '@/lib/fuguang/client/filter'
import { topResolution } from '@/lib/fuguang/resolutions'
import { SearchIcon } from './Icons'

interface HeroProps {
  /** 当前生效的关键词筛选值（URL 初始 q / 清空后同步回输入框）。 */
  query: string
  /** 提交 Hero 搜索：设置 q 并滚动到 #gallery。 */
  onSearch: (value: string) => void
  /** 点击热门关键词：重置筛选、只保留该 q 并滚动到 #gallery。 */
  onQuickQuery: (value: string) => void
  /** 点击设备 CTA：重置筛选、只保留设备并滚动到 #gallery。 */
  onQuickDevice: (device: DeviceId) => void
}

const QUICK_KEYWORDS = ['极光', '玄猫', '国风', '留白', '天空列车'] as const
const HERO_CATEGORY_COUNT = categories.length
const HERO_DEVICE_COUNT = devices.length

const DESKTOP_POOL: Work[] = works.filter((work) => work.device === 'desktop')
const PHONE_POOL: Work[] = works.filter((work) => work.device === 'phone')

const DESKTOP_ICONS = [
  { kind: 'gallery', label: '壁纸馆' },
  { kind: 'orbit', label: '星图' },
  { kind: 'star', label: '本期精选' },
  { kind: 'trash', label: '回收站' },
] as const

function pickRandomDifferent(pool: Work[], currentSlug?: string): Work | null {
  if (pool.length === 0) return null
  if (pool.length === 1) return pool[0] ?? null
  const choices = pool.filter((work) => work.slug !== currentSlug)
  return choices[Math.floor(Math.random() * choices.length)] ?? pool[0] ?? null
}

function DesktopGlyph({ kind }: { kind: (typeof DESKTOP_ICONS)[number]['kind'] }) {
  if (kind === 'gallery') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="8.5" cy="9" r="1.2" />
        <path d="M21 15l-5-5L6 20" />
      </svg>
    )
  }
  if (kind === 'orbit') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="2.2" />
        <ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-28 12 12)" />
        <path d="M19 5.5l1.3 2.6" />
      </svg>
    )
  }
  if (kind === 'star') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3z" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v6M14 11v6" />
    </svg>
  )
}

interface ClockReadout {
  date: string
  time: string
}

function readClock(): ClockReadout {
  const now = new Date()
  return {
    date: `${now.getMonth() + 1}月${now.getDate()}日 · 星期${'日一二三四五六'[now.getDay()]}`,
    time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
  }
}

/**
 * 首页 Hero：主标题、Hero 搜索、热门关键词、设备 CTA、双设备预览与馆藏统计。
 * 桌面 / 手机预览会在对应比例的作品中随机放映；手机时钟跟随真实时间并居中。
 */
export function Hero({ query, onSearch, onQuickQuery, onQuickDevice }: HeroProps) {
  const [value, setValue] = useState(query)
  const [clock, setClock] = useState<ClockReadout | null>(null)
  const [paused, setPaused] = useState(false)
  const [deskWork, setDeskWork] = useState<Work | null>(() => getWork(site.featured.heroDesktop) ?? null)
  const [phoneWork, setPhoneWork] = useState<Work | null>(() => getWork(site.featured.heroPhone) ?? null)

  // 外部筛选变化（清空筛选、快捷关键词、URL 回退等）时同步 Hero 输入框。
  useEffect(() => {
    setValue(query)
  }, [query])

  // 真实时间：无 SSR / 客户端不一致（首屏先占位，挂载后按本地时间显示，每分钟对齐刷新）。
  useEffect(() => {
    let timer: number | undefined
    const tick = () => {
      setClock(readClock())
      const now = new Date()
      timer = window.setTimeout(tick, (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 50)
    }
    tick()
    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [])

  // 默认尊重「减少动态效果」；用户仍可手动点“继续轮播”覆盖。
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (media.matches) setPaused(true)
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setPaused(true)
    }
    media.addEventListener?.('change', onChange)
    return () => media.removeEventListener?.('change', onChange)
  }, [])

  // 桌面屏随机轮播：随机间隔 4.2–6.2s，避免立即重复；页面隐藏时不换图。
  useEffect(() => {
    if (paused) return
    let timer: number
    const tick = () => {
      if (!document.hidden) {
        setDeskWork((prev) => pickRandomDifferent(DESKTOP_POOL, prev?.slug))
      }
      timer = window.setTimeout(tick, 4200 + Math.random() * 2000)
    }
    timer = window.setTimeout(tick, 4200 + Math.random() * 2000)
    return () => window.clearTimeout(timer)
  }, [paused])

  // 手机屏随机轮播：随机间隔 3.3–5.4s。与桌面屏错开，画面不会同时跳。
  useEffect(() => {
    if (paused) return
    let timer: number
    const tick = () => {
      if (!document.hidden) {
        setPhoneWork((prev) => pickRandomDifferent(PHONE_POOL, prev?.slug))
      }
      timer = window.setTimeout(tick, 3300 + Math.random() * 2100)
    }
    timer = window.setTimeout(tick, 3300 + Math.random() * 2100)
    return () => window.clearTimeout(timer)
  }, [paused])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSearch(value.trim())
  }

  const deskTop = deskWork ? topResolution(deskWork) : null
  const phoneTop = phoneWork ? topResolution(phoneWork) : null

  return (
    <section className="hero" aria-labelledby="heroTitle">
      <span className="hero-orbit hero-orbit--a" aria-hidden="true"></span>
      <span className="hero-orbit hero-orbit--b" aria-hidden="true"></span>

      <div className="wrap hero-grid">
        <div className="hero-copy">
          <p className="hero-eyebrow">
            <span className="dot" aria-hidden="true"></span>
            全品类高清壁纸馆
            <i aria-hidden="true"></i>
            VOL.02 · 2026.12
          </p>
          <h1 id="heroTitle">
            <span>每一屏，都值得</span>
            <span className="accent">一眼惊艳。</span>
          </h1>
          <p className="hero-lead">
            从国风幻想、山川湖海，到动漫人物、极简与科幻——<strong>{TOTAL_WORKS} 张精选壁纸</strong>
            ，按手机 <b>9:16 最高 2K</b> 与电脑 <b>16:9 最高 4K</b> 两种规格备好。今天，想换一个怎样的世界？
          </p>

          <form className="hero-search" id="heroSearch" role="search" onSubmit={handleSubmit}>
            <SearchIcon />
            <label className="sr-only" htmlFor="heroSearchInput">
              搜索壁纸
            </label>
            <input
              id="heroSearchInput"
              name="q"
              type="search"
              placeholder="搜壁纸：极光、玄猫、国风、留白…"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={QUERY_MAX_LENGTH}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            <button className="hero-search-btn" type="submit">
              搜一搜 <span aria-hidden="true">→</span>
            </button>
          </form>

          <div className="hero-keywords" aria-label="热门搜索">
            <span>大家在搜</span>
            {QUICK_KEYWORDS.map((keyword) => (
              <button
                key={keyword}
                type="button"
                data-quick-query={keyword}
                onClick={() => onQuickQuery(keyword)}
              >
                {keyword}
              </button>
            ))}
          </div>

          <div className="hero-ctas" aria-label="按设备找壁纸">
            {devices.map((device) => (
              <button
                key={device.id}
                className="device-cta"
                type="button"
                data-quick-device={device.id}
                onClick={() => onQuickDevice(device.id)}
              >
                <span className="device-glyph" aria-hidden="true">
                  {device.glyph}
                </span>
                <span className="device-words">
                  <strong>{device.name}</strong>
                  <small>
                    {device.ratio} · {device.id === 'phone' ? '最高 2K' : '最高 4K'} · {DEVICE_COUNTS[device.id]} 张
                  </small>
                </span>
                <span className="device-go" aria-hidden="true">
                  →
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="hero-stage" aria-label="壁纸设备预览">
          <button
            type="button"
            className="hero-autoplay"
            id="heroAutoplay"
            data-hero-autoplay
            data-paused={paused ? '1' : '0'}
            aria-pressed={paused}
            aria-label={paused ? '继续自动轮播屏幕预览' : '暂停自动轮播屏幕预览'}
            onClick={() => setPaused((value) => !value)}
          >
            <span className="hero-autoplay-glyph" aria-hidden="true">
              {paused ? '▶' : 'Ⅱ'}
            </span>
            {paused ? '继续轮播' : '暂停轮播'}
          </button>

          {deskWork && (
            <figure className="desk-mock" data-hero-preview="desktop" data-work-slug={deskWork.slug}>
              <span className="dev-tag">
                <i aria-hidden="true"></i> DESKTOP · 16:9
              </span>
              <div className="desk-frame">
                <div className="desk-screen">
                  <img
                    key={deskWork.slug}
                    className="mock-roll"
                    src={deskWork.thumb}
                    alt={deskWork.alt}
                    width={480}
                    height={270}
                    fetchPriority="high"
                    decoding="async"
                  />
                  <div className="desk-os" aria-hidden="true">
                    <div className="desk-os-bar">
                      <span className="desk-os-name">
                        <i></i> 浮光 OS
                      </span>
                      <span className="desk-os-menu">图库　星图　设置</span>
                      <span className="desk-os-time">{clock?.time ?? '--:--'}</span>
                    </div>
                    <div className="desk-icons">
                      {DESKTOP_ICONS.map((item) => (
                        <span className="desk-icon" key={item.kind}>
                          <span className="desk-icon-glyph">
                            <DesktopGlyph kind={item.kind} />
                          </span>
                          <span className="desk-icon-label">{item.label}</span>
                        </span>
                      ))}
                    </div>
                    <div className="desk-os-dock">
                      <i></i><i></i><i></i><i></i>
                    </div>
                  </div>
                </div>
              </div>
              <figcaption>
                <span>{deskWork.title}</span>
                <small>
                  {categoryMap[deskWork.category]?.name ?? ''} · 最高 {deskTop?.label}
                </small>
              </figcaption>
            </figure>
          )}
          {phoneWork && (
            <figure className="phone-mock" data-hero-preview="phone" data-work-slug={phoneWork.slug}>
              <div className="phone-shell">
                <div className="phone-screen">
                  <img
                    key={phoneWork.slug}
                    className="mock-roll"
                    src={phoneWork.thumb}
                    alt={phoneWork.alt}
                    width={270}
                    height={480}
                    decoding="async"
                  />
                  <div className="phone-ui" aria-hidden="true">
                    <div className="phone-clock">
                      {clock ? (
                        <>
                          <span className="phone-date">{clock.date}</span>
                          <strong>{clock.time}</strong>
                        </>
                      ) : (
                        <>
                          <span className="phone-date">正在校准时间</span>
                          <strong>--:--</strong>
                        </>
                      )}
                    </div>
                    <span className="phone-hint">浮光锁屏 · 随机放映</span>
                  </div>
                </div>
              </div>
              <figcaption>
                <span>{phoneWork.title}</span>
                <small>
                  {categoryMap[phoneWork.category]?.name ?? ''} · 最高 {phoneTop?.label}
                </small>
              </figcaption>
            </figure>
          )}
        </div>
      </div>

      <div className="wrap">
        <div className="hero-stats" aria-label="馆藏统计">
          <div>
            <strong data-stat="works">{formatCount(TOTAL_WORKS)}</strong>
            <span>张精选壁纸</span>
          </div>
          <div>
            <strong data-stat="categories">{HERO_CATEGORY_COUNT}</strong>
            <span>个壁纸分类</span>
          </div>
          <div>
            <strong data-stat="devices">{HERO_DEVICE_COUNT}</strong>
            <span>种屏幕规格</span>
          </div>
          <div>
            <strong data-stat="legacy">{LEGACY_COUNT}</strong>
            <span>张旧藏回归</span>
          </div>
        </div>
      </div>
    </section>
  )
}
