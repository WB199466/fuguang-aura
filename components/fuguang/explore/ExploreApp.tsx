'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { works } from '@/lib/fuguang/data'
import type { CategoryId, Collection, DeviceId, Work } from '@/lib/fuguang/types'
import type { DailyEntry } from '@/lib/fuguang/daily'
import {
  DEFAULT_FILTER,
  PAGE_SIZE,
  buildExploreQuery,
  cleanQuery,
  dialogSequence,
  filterForCollection,
  filterFingerprint,
  filterWorks,
  hasActiveFilter,
  likeCountOf,
  parseExploreSearchParams,
  type ExploreFilter,
  type LikeCounts,
} from '@/lib/fuguang/client/filter'
import { fetchMe, setWorkLike } from '@/lib/fuguang/client/api'
import { motionBehavior } from '@/lib/fuguang/client/ui'
import { SiteHeader } from './SiteHeader'
import { Hero } from './Hero'
import { Ticker } from './Ticker'
import { Featured } from './Featured'
import { TodayTheme } from './TodayTheme'
import { Categories } from './Categories'
import { Library } from './Library'
import { Ranking } from './Ranking'
import { Collections } from './Collections'
import { About } from './About'
import { SiteFooter } from './SiteFooter'
import { WorkDialog } from './WorkDialog'
import { SubmitDialog } from './SubmitDialog'
import { ToastStack, type ToastItem, type ToastTone } from './Toast'

const WORK_BY_SLUG: ReadonlyMap<string, Work> = new Map(works.map((work) => [work.slug, work]))

interface ExploreAppProps {
  /** 服务端从 searchParams 归一化得到的初始筛选状态（首帧 SSR 即按此渲染）。 */
  initialFilter: ExploreFilter
  /** 「浮光宇宙-今日主题」：仅当存在 approved 的 daily 条目时传入；无数据时区块不渲染。 */
  today?: { entry: DailyEntry; isFallback: boolean } | null
}

function errorMessageOf(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message
  return fallback
}

/**
 * `/explore` 的全部交互由这里统一编排：
 * - 筛选 / 搜索 / 排序 / URL（replaceState）双向同步；popstate 时重新解析 URL；
 * - 结果集、分页（加载更多）、详情弹层的上一张 / 下一张序列；
 * - 喜欢（/api/me 初始化 + 乐观更新 + 失败回滚 + 服务端校准）；
 * - 投稿、下载、轻提示、全屏 / 弹层打开时锁定页面滚动（由 dialog 负责）；
 * - 站内快捷入口（Hero 搜索 / 热门词 / 设备 CTA、分类卡、专题、footer 快速链接）。
 */
export function ExploreApp({ initialFilter, today = null }: ExploreAppProps) {
  const [filter, setFilter] = useState<ExploreFilter>(initialFilter)
  const [queryDraft, setQueryDraft] = useState(initialFilter.query)
  const [paging, setPaging] = useState<{ key: string; limit: number }>({ key: '', limit: PAGE_SIZE })
  const [counts, setCounts] = useState<LikeCounts>({})
  const [likedSlugs, setLikedSlugs] = useState<ReadonlySet<string>>(() => new Set<string>())
  const [pendingLikes, setPendingLikes] = useState<ReadonlySet<string>>(() => new Set<string>())
  const [dialogSlug, setDialogSlug] = useState<string | null>(null)
  const [submitOpen, setSubmitOpen] = useState(false)
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const pendingRef = useRef<ReadonlySet<string>>(pendingLikes)
  pendingRef.current = pendingLikes
  const toastSeq = useRef(0)
  const toastTimers = useRef<Map<number, number>>(new Map())
  const searchFocusTimer = useRef<number | null>(null)

  /* ------------------------------ derived state ----------------------------- */

  /** 分页归属键：条件 + 排序任一变化都回退到第一页（12 张）。 */
  const listKey = `${filterFingerprint(filter)}|${filter.sort}`
  const limit = paging.key === listKey ? paging.limit : PAGE_SIZE

  const results = useMemo(() => filterWorks(filter, counts), [filter, counts])
  const sequence = useMemo(
    () => (dialogSlug ? dialogSequence(dialogSlug, results, counts) : []),
    [dialogSlug, results, counts],
  )

  /** 条件/排序一变就丢弃旧的分页步数；否则回到之前筛过的条件时会“复活”上次加载到 36 张的状态。 */
  useEffect(() => {
    setPaging((prev) => (prev.key === listKey ? prev : { key: listKey, limit: PAGE_SIZE }))
  }, [listKey])

  /* --------------------------------- URL sync -------------------------------- */

  useEffect(() => {
    const query = buildExploreQuery(filter)
    const nextUrl = `/explore${query ? `?${query}` : ''}${window.location.hash}`
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (current !== nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl)
    }
  }, [filter])

  useEffect(() => {
    const onPopState = () => {
      const next = parseExploreSearchParams(new URLSearchParams(window.location.search))
      setFilter(next)
      setQueryDraft(next.query)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  /* ------------------------------- me / likes ------------------------------- */

  useEffect(() => {
    let alive = true
    fetchMe()
      .then((me) => {
        if (!alive) return
        setCounts(me.counts ?? {})
        setLikedSlugs(new Set(Array.isArray(me.likedSlugs) ? me.likedSlugs : []))
      })
      .catch(() => {
        /* /api/me 不可用时保持种子数据：浏览、搜索、筛选不受影响，点赞时会再给错误提示。 */
      })
    return () => {
      alive = false
    }
  }, [])

  /* --------------------------------- toasts --------------------------------- */

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimers.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      toastTimers.current.delete(id)
    }
    setToasts((prev) => prev.filter((toast) => toast.id !== id))
  }, [])

  const pushToast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = ++toastSeq.current
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }])
      const timer = window.setTimeout(() => dismissToast(id), tone === 'error' ? 5600 : 3800)
      toastTimers.current.set(id, timer)
    },
    [dismissToast],
  )

  useEffect(
    () => () => {
      toastTimers.current.forEach((timer) => window.clearTimeout(timer))
      toastTimers.current.clear()
      if (searchFocusTimer.current !== null) window.clearTimeout(searchFocusTimer.current)
    },
    [],
  )

  /* --------------------------------- actions -------------------------------- */

  const toggleLike = useCallback(
    async (slug: string) => {
      if (pendingRef.current.has(slug)) return
      const likedBefore = likedSlugs.has(slug)
      const beforeCount = counts[slug] ?? WORK_BY_SLUG.get(slug)?.likes ?? 0
      const wish = !likedBefore

      pendingRef.current = new Set(pendingRef.current).add(slug)
      setPendingLikes((prev) => new Set(prev).add(slug))
      setLikedSlugs((prev) => {
        const next = new Set(prev)
        if (wish) next.add(slug)
        else next.delete(slug)
        return next
      })
      setCounts((prev) => ({ ...prev, [slug]: Math.max(0, beforeCount + (wish ? 1 : -1)) }))

      try {
        const response = await setWorkLike(slug, wish)
        setLikedSlugs((prev) => {
          const next = new Set(prev)
          if (response.liked) next.add(slug)
          else next.delete(slug)
          return next
        })
        setCounts((prev) => ({ ...prev, [slug]: response.likes }))
      } catch (error) {
        setLikedSlugs((prev) => {
          const next = new Set(prev)
          if (likedBefore) next.add(slug)
          else next.delete(slug)
          return next
        })
        setCounts((prev) => ({ ...prev, [slug]: beforeCount }))
        pushToast(errorMessageOf(error, '操作失败，请稍后再试。'), 'error')
      } finally {
        const after = new Set(pendingRef.current)
        after.delete(slug)
        pendingRef.current = after
        setPendingLikes((prev) => {
          const next = new Set(prev)
          next.delete(slug)
          return next
        })
      }
    },
    [counts, likedSlugs, pushToast],
  )

  const scrollToGallery = useCallback((focusSearch = false) => {
    const gallery = document.getElementById('gallery')
    if (gallery) gallery.scrollIntoView({ behavior: motionBehavior(), block: 'start' })
    if (searchFocusTimer.current !== null) window.clearTimeout(searchFocusTimer.current)
    if (focusSearch) {
      searchFocusTimer.current = window.setTimeout(() => {
        const input = document.getElementById('searchInput') as HTMLInputElement | null
        if (input) {
          input.focus({ preventScroll: true })
          input.select()
        }
      }, 60)
    }
  }, [])

  const updateFilter = useCallback((patch: Partial<ExploreFilter>) => {
    setFilter((prev) => ({ ...prev, ...patch }))
  }, [])

  /** 画廊搜索框输入：草稿立即更新；筛选里的 q 实时清洗后同步（与 URL 同步）。 */
  const handleQueryDraft = useCallback((value: string) => {
    setQueryDraft(value)
    const q = cleanQuery(value)
    setFilter((prev) => (prev.query === q ? prev : { ...prev, query: q }))
  }, [])

  /** 画廊搜索提交：只接受干净的 q；不重置其他条件。 */
  const handleSearchSubmit = useCallback((value: string) => {
    const q = cleanQuery(value)
    setQueryDraft(q)
    setFilter((prev) => (prev.query === q ? prev : { ...prev, query: q }))
  }, [])

  /** Hero 搜索提交：设置 q（共用），并滚到 #gallery。 */
  const handleHeroSearch = useCallback(
    (value: string) => {
      const q = cleanQuery(value)
      setQueryDraft(q)
      setFilter((prev) => ({ ...prev, query: q }))
      scrollToGallery()
    },
    [scrollToGallery],
  )

  /** Hero 热门关键词 / 设备 CTA：重置全部条件，只保留该项。 */
  const handleQuickQuery = useCallback(
    (value: string) => {
      const q = cleanQuery(value)
      setQueryDraft(q)
      setFilter({ ...DEFAULT_FILTER, query: q })
      scrollToGallery()
    },
    [scrollToGallery],
  )

  const handleQuickDevice = useCallback(
    (device: DeviceId) => {
      setQueryDraft('')
      setFilter({ ...DEFAULT_FILTER, device })
      scrollToGallery()
    },
    [scrollToGallery],
  )

  /** 分类卡：重置全部条件，只保留该题材，并滚到画廊。 */
  const handleCategory = useCallback(
    (category: CategoryId) => {
      setQueryDraft('')
      setFilter({ ...DEFAULT_FILTER, category })
      scrollToGallery()
    },
    [scrollToGallery],
  )

  /** Ticker 末项「36 张精选壁纸」：清空全部筛选，回到完整壁纸库。 */
  const handleAllWallpapers = useCallback(() => {
    setQueryDraft('')
    setFilter({ ...DEFAULT_FILTER })
    scrollToGallery()
  }, [scrollToGallery])

  /** 专题卡：重置后套用专题自带筛选，并滚到画廊。 */
  const handleCollection = useCallback(
    (collection: Collection) => {
      const next = filterForCollection(collection)
      setQueryDraft(next.query)
      setFilter(next)
      scrollToGallery()
    },
    [scrollToGallery],
  )

  const handleClear = useCallback(() => {
    setQueryDraft('')
    setFilter({ ...DEFAULT_FILTER })
    /* 清空按钮自身会随筛选态消失，“清空筛选”后把焦点交给始终可见的搜索框，避免掉到 body。 */
    window.requestAnimationFrame(() => {
      document.getElementById('searchInput')?.focus({ preventScroll: true })
    })
  }, [])

  const handleResetEmpty = useCallback(() => {
    setQueryDraft('')
    setFilter({ ...DEFAULT_FILTER })
    const gallery = document.getElementById('gallery')
    if (gallery) gallery.scrollIntoView({ behavior: motionBehavior(), block: 'start' })
    /* 空态的“重置全部筛选”按钮重置后会被结果网格取代，焦点交给搜索框。 */
    window.requestAnimationFrame(() => {
      document.getElementById('searchInput')?.focus({ preventScroll: true })
    })
  }, [])

  const handleLoadMore = useCallback(() => {
    setPaging((prev) => ({
      key: listKey,
      limit: (prev.key === listKey ? prev.limit : PAGE_SIZE) + PAGE_SIZE,
    }))
  }, [listKey])

  const focusSearch = useCallback(() => scrollToGallery(true), [scrollToGallery])

  const openWork = useCallback((slug: string) => {
    setSubmitOpen(false)
    setDialogSlug(slug)
  }, [])

  const openSubmit = useCallback(() => {
    setDialogSlug(null)
    setSubmitOpen(true)
  }, [])

  /* ------------------------------ keyboard `/` ------------------------------ */

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return
      if (dialogSlug || submitOpen) return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
      const slash = event.key === '/'
      const cmdK = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'
      if (slash || cmdK) {
        event.preventDefault()
        scrollToGallery(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialogSlug, submitOpen, scrollToGallery])

  /* ---------------------------------- render -------------------------------- */

  const filterIsActive = hasActiveFilter(filter)

  return (
    <div className="fg-explore" id="top">
      <a className="skip-link" href="#gallery">
        跳到壁纸库
      </a>
      <SiteHeader onOpenSubmit={openSubmit} onFocusSearch={focusSearch} />
      <main>
        <Hero
          query={filter.query}
          onSearch={handleHeroSearch}
          onQuickQuery={handleQuickQuery}
          onQuickDevice={handleQuickDevice}
        />
        <Ticker
          onCategory={handleCategory}
          onDevice={handleQuickDevice}
          onAll={handleAllWallpapers}
        />
        {today ? <TodayTheme entry={today.entry} isFallback={today.isFallback} /> : null}
        <Featured onOpen={openWork} onOpenSubmit={openSubmit} />
        <Categories onCategory={handleCategory} />
        <Library
          filter={filter}
          queryDraft={queryDraft}
          results={results}
          limit={limit}
          counts={counts}
          likedSlugs={likedSlugs}
          pendingLikes={pendingLikes}
          onFilterChange={updateFilter}
          onQueryDraft={handleQueryDraft}
          onSearchSubmit={handleSearchSubmit}
          onClear={handleClear}
          onLoadMore={handleLoadMore}
          onResetEmpty={handleResetEmpty}
          onOpen={openWork}
          onToggleLike={toggleLike}
        />
        <Ranking counts={counts} onOpen={openWork} />
        <Collections onCollection={handleCollection} />
        <About onOpenSubmit={openSubmit} />
      </main>
      <SiteFooter
        onQuickDevice={handleQuickDevice}
        onQuickCategory={handleCategory}
        onOpenSubmit={openSubmit}
        onFocusSearch={focusSearch}
      />

      <WorkDialog
        openSlug={dialogSlug}
        sequence={sequence}
        counts={counts}
        likedSlugs={likedSlugs}
        pendingLikes={pendingLikes}
        onNavigate={setDialogSlug}
        onClose={() => setDialogSlug(null)}
        onToggleLike={toggleLike}
        onToast={pushToast}
      />
      <SubmitDialog open={submitOpen} onClose={() => setSubmitOpen(false)} onToast={pushToast} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* 供 QA / 调试读取的只读状态（不参与视觉） */}
      <span className="sr-only" data-explore-state="true" aria-hidden="true">
        {`device=${filter.device};category=${filter.category};color=${filter.color};style=${filter.style};q=${filter.query};sort=${filter.sort};total=${results.length};shown=${Math.min(limit, results.length)};active=${filterIsActive ? '1' : '0'}`}
      </span>
    </div>
  )
}
