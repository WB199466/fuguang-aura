'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { GateIcon, MarkIcon, SearchIcon } from './Icons'

interface SiteHeaderProps {
  /** 打开投稿弹层。 */
  onOpenSubmit: () => void
  /** 滚动到画廊搜索框并聚焦。 */
  onFocusSearch: () => void
}

const NAV_ITEMS: Array<{ href: string; label: string; small: string }> = [
  { href: '#featured', label: '今日精选', small: "EDITOR'S PICKS" },
  { href: '#categories', label: '壁纸分类', small: 'BROWSE BY MOOD' },
  { href: '#gallery', label: '全部壁纸', small: 'THE LIBRARY' },
  { href: '#ranking', label: '人气榜', small: 'MOST LOVED' },
  { href: '#collections', label: '专题', small: 'CURATED SETS' },
]

/**
 * /explore 站点头部：品牌回家（/explore）、区块锚点、搜索、星门（/）、投稿、
 * 移动端汉堡菜单（aria-expanded / Esc 关闭 / 点链接关闭）。
 */
export function SiteHeader({ onOpenSubmit, onFocusSearch }: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const closeMenu = useCallback((restoreFocus = false) => {
    setMenuOpen(false)
    if (restoreFocus) {
      window.requestAnimationFrame(() => toggleRef.current?.focus({ preventScroll: true }))
    }
  }, [])

  // Esc 关闭移动菜单并把焦点还给汉堡按钮。
  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMenu(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen, closeMenu])

  // 拉宽到桌面断点时自动收起移动菜单，避免隐藏面板残留展开状态。
  useEffect(() => {
    if (!menuOpen) return
    const mq = window.matchMedia('(min-width: 1101px)')
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [menuOpen])

  const handleMobileSearch = () => {
    closeMenu()
    onFocusSearch()
  }

  const handleMobileSubmit = () => {
    closeMenu()
    onOpenSubmit()
  }

  return (
    <header className={`site-header${scrolled ? ' is-scrolled' : ''}`} id="siteHeader">
      <div className="wrap header-inner">
        <a className="brand" href="/explore" aria-label="浮光宇宙 · 首页">
          <MarkIcon />
          <span className="brand-words">
            <strong>浮光宇宙</strong>
            <small>FUGUANG UNIVERSE</small>
          </span>
        </a>

        <nav className="site-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className="header-actions">
          <button
            className="header-search"
            id="headerSearch"
            type="button"
            aria-label="搜索壁纸"
            aria-keyshortcuts="Control+K Meta+K"
            onClick={onFocusSearch}
          >
            <SearchIcon />
            <span>搜壁纸</span>
            <kbd>Ctrl K</kbd>
          </button>
          <a className="gate-link" href="/" aria-label="回到星盘入口" title="回到星盘入口">
            <GateIcon />
            <span>星门</span>
          </a>
          <button className="submit-btn" type="button" onClick={onOpenSubmit}>
            投稿
          </button>
          <button
            ref={toggleRef}
            className="menu-toggle"
            id="menuToggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobileNav"
            aria-label={menuOpen ? '关闭导航菜单' : '打开导航菜单'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span></span>
            <span></span>
          </button>
        </div>
      </div>

      <nav
        className="mobile-nav"
        id="mobileNav"
        aria-label="移动端导航"
        hidden={!menuOpen}
      >
        {NAV_ITEMS.map((item) => (
          <a key={item.href} href={item.href} onClick={() => closeMenu()}>
            <span>{item.label}</span>
            <small>{item.small}</small>
          </a>
        ))}
        <div className="mobile-nav-actions">
          <button
            className="btn-solid mobile-search-btn"
            type="button"
            onClick={handleMobileSearch}
          >
            搜一搜壁纸
          </button>
          <button
            className="btn-line mobile-submit-btn"
            type="button"
            onClick={handleMobileSubmit}
          >
            投稿你的壁纸
          </button>
          <a className="mobile-gate" href="/" onClick={() => closeMenu()}>
            ← 重返星门，再看一眼银河
          </a>
        </div>
      </nav>
    </header>
  )
}
