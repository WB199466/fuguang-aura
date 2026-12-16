'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import {
  categories,
  categoryMap,
  deviceMap,
  formatCount,
  getWork,
} from '@/lib/fuguang/data'
import type { Work } from '@/lib/fuguang/types'
import {
  likeCountOf,
  workColorNames,
  workStyleNames,
  type LikeCounts,
} from '@/lib/fuguang/client/filter'
import { ApiError, requestDownload } from '@/lib/fuguang/client/api'
import { trapTabKey } from '@/lib/fuguang/client/focus'
import { workResolutions, type ResolutionKey } from '@/lib/fuguang/resolutions'
import {
  buildDownloadFilename,
  pad2,
  sealChar,
  triggerAnchorDownload,
} from '@/lib/fuguang/client/ui'
import { CloseIcon, DownloadIcon, HeartIcon } from './Icons'

interface WorkDialogProps {
  /** 当前打开的作品 slug；null 表示关闭。 */
  openSlug: string | null
  /** 上一张 / 下一张的轮播序列（来自当前筛选的完整结果，或全库人气榜兜底）。 */
  sequence: Work[]
  counts: LikeCounts
  likedSlugs: ReadonlySet<string>
  pendingLikes: ReadonlySet<string>
  onNavigate: (slug: string) => void
  onClose: () => void
  onToggleLike: (slug: string) => void
  onDownloaded?: (slug: string, downloads: number) => void
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void
}

/**
 * 壁纸详情弹层（原生 `<dialog>`，showModal 提供焦点陷阱与 Esc 关闭）。
 * 点击遮罩、Esc、关闭按钮均可关闭；打开时锁定页面滚动；关闭后焦点回到触发元素。
 */
export function WorkDialog({
  openSlug,
  sequence,
  counts,
  likedSlugs,
  pendingLikes,
  onNavigate,
  onClose,
  onToggleLike,
  onDownloaded,
  onToast,
}: WorkDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const infoRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const [downloading, setDownloading] = useState(false)
  const [resolutionChoice, setResolutionChoice] = useState<{
    slug: string
    key: ResolutionKey
  } | null>(null)

  const work = openSlug ? sequence.find((item) => item.slug === openSlug) ?? getWork(openSlug) : undefined
  const activeSlug = work?.slug ?? null

  /* 打开 / 关闭原生 dialog，并记录触发元素用于关闭后归还焦点。 */
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (activeSlug && work) {
      if (!dialog.open) {
        const active = document.activeElement
        triggerRef.current = active instanceof HTMLElement ? active : null
        dialog.showModal()
        closeRef.current?.focus({ preventScroll: true })
      }
    } else if (dialog.open) {
      dialog.close()
    }
  }, [activeSlug, work])

  /* 打开时锁定页面滚动（html.fg-scroll-locked { overflow: hidden }）。 */
  useEffect(() => {
    if (!activeSlug) return
    document.documentElement.classList.add('fg-scroll-locked')
    return () => document.documentElement.classList.remove('fg-scroll-locked')
  }, [activeSlug])

  /* 切换作品时把弹层内滚动位置归零（移动端整层可滚，桌面端右侧信息栏可滚）。 */
  useEffect(() => {
    if (!activeSlug) return
    if (shellRef.current) shellRef.current.scrollTop = 0
    if (infoRef.current) infoRef.current.scrollTop = 0
  }, [activeSlug])

  /* 原生 close 事件（Esc / 程序化关闭）：清理下载态、归还焦点，并通知父级。 */
  const handleNativeClose = () => {
    setDownloading(false)
    /* 原生 close 事件先于 React 清理 effect 触发；此处同步释放滚动锁，避免关闭瞬间仍锁背景。 */
    if (!document.querySelector('dialog[open]')) {
      document.documentElement.classList.remove('fg-scroll-locked')
    }
    const target = triggerRef.current
    triggerRef.current = null
    if (target && target.isConnected) {
      window.requestAnimationFrame(() => {
        if (target.isConnected) target.focus({ preventScroll: true })
      })
    }
    onCloseRef.current()
  }

  const step = (delta: number) => {
    if (!work || sequence.length === 0) return
    let index = sequence.findIndex((item) => item.slug === work.slug)
    if (index < 0) index = 0
    const next = sequence[(index + delta + sequence.length) % sequence.length]
    if (next) onNavigate(next.slug)
  }

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target !== event.currentTarget) return
    const rect = event.currentTarget.getBoundingClientRect()
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    if (outside) onClose()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    /* Tab / Shift+Tab 在弹层内循环，焦点不离开模态框。 */
    if (event.key === 'Tab') {
      trapTabKey(dialogRef.current, event)
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const target = event.target as HTMLElement | null
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
    event.preventDefault()
    step(event.key === 'ArrowLeft' ? -1 : 1)
  }

  const handleDownload = async (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    if (!work || downloading) return
    setDownloading(true)
    try {
      const result = await requestDownload(work.slug, chosen?.key)
      const filename = result.filename || buildDownloadFilename(work.slug, work.ratio, chosen?.key)
      triggerAnchorDownload(result.url, filename)
      onDownloaded?.(work.slug, result.downloads)
      onToast(`已开始下载《${work.title}》`, 'success')
    } catch (error) {
      const message = error instanceof ApiError ? error.message : '请稍后再试。'
      onToast(`下载失败：${message}`, 'error')
    } finally {
      setDownloading(false)
    }
  }

  const index = work ? sequence.findIndex((item) => item.slug === work.slug) : -1
  const total = sequence.length
  const liked = work ? likedSlugs.has(work.slug) : false
  const likes = work ? likeCountOf(work, counts) : 0
  const cat = work ? categoryMap[work.category] : undefined
  const dev = work ? deviceMap[work.device] : undefined
  const resolutions = work ? workResolutions(work) : []
  const chosen =
    resolutions.find(
      (option) => resolutionChoice?.slug === work?.slug && option.key === resolutionChoice?.key,
    ) ?? resolutions[resolutions.length - 1]

  return (
    <dialog
      className="work-dialog"
      id="workDialog"
      ref={dialogRef}
      aria-labelledby="wdTitle"
      aria-modal="true"
      data-work-slug={work?.slug}
      onClose={handleNativeClose}
      onClick={handleBackdropClick}
      onKeyDown={handleKeyDown}
    >
      {work && (
        <>
          <div className="wd-shell" id="wdShell" ref={shellRef}>
          <div className="wd-media">
            <figure className="wd-figure">
              <img id="wdImage" src={work.image} alt={work.alt} decoding="async" />
            </figure>
            <div className="wd-nav">
              <button id="wdPrev" type="button" onClick={() => step(-1)}>
                <span aria-hidden="true">←</span> 上一张
              </button>
              <span className="wd-count" id="wdIndex" aria-live="polite">
                {pad2(index + 1)} / {pad2(total)}
              </span>
              <button id="wdNext" type="button" onClick={() => step(1)}>
                下一张 <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <div className="wd-info" id="wdInfo" ref={infoRef}>
            <p className="wd-kicker" id="wdKicker">
              {cat ? `${cat.name} · ${cat.en}` : ''}
            </p>
            <h2 className="wd-title" id="wdTitle">
              {work.title}
            </h2>
            <p className="wd-sub" id="wdSub">
              {work.sub}
            </p>
            <div className="wd-author">
              <span className="wd-seal" id="wdSeal" aria-hidden="true">
                {sealChar(work.author)}
              </span>
              <div>
                <strong id="wdAuthor">{work.author}</strong>
                <small id="wdRole">{work.role || (work.legacy ? 'V1.12 馆藏' : '造梦者')}</small>
              </div>
              <span className="wd-date" id="wdDate">
                {work.date}
              </span>
            </div>
            <p className="wd-desc" id="wdDesc">
              {work.desc}
            </p>
            <div className="wd-tags" id="wdTags" aria-label="标签">
              {work.tags.map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>

            <dl className="wd-specs">
              <div>
                <dt>设备</dt>
                <dd id="wdDevice">{dev ? dev.name : ''}</dd>
              </div>
              <div>
                <dt>画幅</dt>
                <dd id="wdAspect">
                  {work.ratio} {work.device === 'phone' ? '竖幅' : '横幅'}
                </dd>
              </div>
              <div>
                <dt>分辨率</dt>
                <dd id="wdRes">{chosen ? `${chosen.label} · ${chosen.res}` : work.res}</dd>
              </div>
              <div>
                <dt>题材</dt>
                <dd id="wdCat">{cat ? cat.name : ''}</dd>
              </div>
              <div>
                <dt>色系</dt>
                <dd id="wdColors">{workColorNames(work)}</dd>
              </div>
              <div>
                <dt>风格</dt>
                <dd id="wdStyles">{workStyleNames(work)}</dd>
              </div>
            </dl>

            {resolutions.length > 1 && chosen ? (
              <div className="wd-res" role="group" aria-labelledby="wdResLabel">
                <span className="wd-res-label" id="wdResLabel">
                  清晰度
                </span>
                <div className="wd-res-options">
                  {resolutions.map((option) => {
                    const active = option.key === chosen.key
                    return (
                      <button
                        key={option.key}
                        type="button"
                        className={`wd-res-btn${active ? ' is-active' : ''}`}
                        data-resolution={option.key}
                        aria-pressed={active}
                        onClick={() => setResolutionChoice({ slug: work.slug, key: option.key })}
                      >
                        <strong>{option.label}</strong>
                        <small>
                          {option.width} × {option.height}
                        </small>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            <div className="wd-actions">
              <a
                className="wd-download"
                id="wdDownload"
                href={chosen?.url ?? work.image}
                download={buildDownloadFilename(work.slug, work.ratio, chosen?.key)}
                aria-label={`下载《${work.title}》 ${chosen?.label ?? ''}（${chosen?.res ?? work.res}）`}
                aria-busy={downloading || undefined}
                onClick={handleDownload}
              >
                <span>
                  <strong>{downloading ? '正在准备下载…' : '下载此壁纸'}</strong>
                  <small id="wdDownloadMeta">
                    WEBP · {chosen ? `${chosen.label} · ${chosen.res}` : work.res}
                  </small>
                </span>
                <DownloadIcon />
              </a>
              <button
                className={`wd-like${liked ? ' is-liked' : ''}`}
                id="wdLike"
                type="button"
                aria-pressed={liked}
                aria-label={liked ? `取消喜欢《${work.title}》` : `喜欢《${work.title}》`}
                disabled={pendingLikes.has(work.slug)}
                onClick={() => onToggleLike(work.slug)}
              >
                <HeartIcon />
                <span id="wdLikeCount">{formatCount(likes)}</span>
              </button>
            </div>
            <p className="wd-license">
              壁纸为设计样张（含 AI 生成图）· 喜欢与下载为本机实时统计 · 作品版权归原作者所有
            </p>
            <a className="wd-permalink" href={`/wallpaper/${work.slug}`}>
              查看独立详情页 <span aria-hidden="true">↗</span>
            </a>
          </div>
          </div>
          {/* 关闭按钮放在滚动容器 .wd-shell 之外：移动端整层滚动时仍固定锚在弹窗右上角。 */}
          <button
            className="wd-close"
            id="wdClose"
            type="button"
            aria-label="关闭壁纸详情"
            ref={closeRef}
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </>
      )}
    </dialog>
  )
}
