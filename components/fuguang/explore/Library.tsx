'use client'

import { useMemo, useRef, type CSSProperties, type FormEvent } from 'react'
import {
  SORT_OPTIONS,
  categories,
  categoryMap,
  colorMap,
  colors,
  formatCount,
  styles,
  works,
} from '@/lib/fuguang/data'
import type { SortId, Work } from '@/lib/fuguang/types'
import {
  CATEGORY_COUNTS,
  COLOR_COUNTS,
  DEVICE_COUNTS,
  QUERY_MAX_LENGTH,
  STYLE_COUNTS,
  TOTAL_WORKS,
  hasActiveFilter,
  likeCountOf,
  type ExploreFilter,
  type LikeCounts,
} from '@/lib/fuguang/client/filter'
import { pad2 } from '@/lib/fuguang/client/ui'
import { HeartIcon, SearchIcon } from './Icons'
import { WorkLink } from './WorkLink'
import { useMasonry } from './useMasonry'

interface LibraryProps {
  filter: ExploreFilter
  /** 画廊搜索框的输入草稿（与 Hero 共用同一个 q，但保留输入中的空格）。 */
  queryDraft: string
  /** 当前筛选 + 排序后的完整结果（不确定分页）。 */
  results: Work[]
  /** 当前已显示数量（初始 12，加载更多 +12）。 */
  limit: number
  counts: LikeCounts
  likedSlugs: ReadonlySet<string>
  pendingLikes: ReadonlySet<string>
  onFilterChange: (patch: Partial<ExploreFilter>) => void
  onQueryDraft: (value: string) => void
  onSearchSubmit: (value: string) => void
  onClear: () => void
  onLoadMore: () => void
  onResetEmpty: () => void
  onOpen: (slug: string) => void
  onToggleLike: (slug: string) => void
}

/** 馆藏编号：按种子数据顺序固定编号（与 Demo 的 NO. 01…36 一致）。 */
const WORK_NO: ReadonlyMap<string, string> = new Map(works.map((work, index) => [work.slug, pad2(index + 1)]))

const DEVICE_TABS: ReadonlyArray<{ id: 'all' | 'phone' | 'desktop'; label: string; short: string; count: number; aria: string }> = [
  { id: 'all', label: '全部', short: '', count: TOTAL_WORKS, aria: `全部壁纸，共 ${TOTAL_WORKS} 张` },
  { id: 'phone', label: '手机 · 9:16', short: '手机壁纸', count: DEVICE_COUNTS.phone, aria: `手机壁纸 · 9:16，共 ${DEVICE_COUNTS.phone} 张` },
  { id: 'desktop', label: '电脑 · 16:9', short: '电脑壁纸', count: DEVICE_COUNTS.desktop, aria: `电脑壁纸 · 16:9，共 ${DEVICE_COUNTS.desktop} 张` },
]

/**
 * 全部壁纸（THE LIBRARY）：设备 tabs、画廊搜索、排序、题材 / 色系 / 风格筛选 chips、
 * 结果状态、瀑布流卡片（真实链接到 /wallpaper/[slug]，左键由父级拦截为详情弹层）、
 * 加载更多、空状态。所有状态由 ExploreApp 统一持有并同步 URL。
 */
export function Library({
  filter,
  queryDraft,
  results,
  limit,
  counts,
  likedSlugs,
  pendingLikes,
  onFilterChange,
  onQueryDraft,
  onSearchSubmit,
  onClear,
  onLoadMore,
  onResetEmpty,
  onOpen,
  onToggleLike,
}: LibraryProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const shown = Math.min(limit, results.length)
  const visible = useMemo(() => results.slice(0, shown), [results, shown])
  const shownKey = useMemo(() => `${filter.sort}:${visible.map((work) => work.slug).join(',')}`, [filter.sort, visible])
  useMasonry(gridRef, shownKey)

  const active = hasActiveFilter(filter)
  const empty = results.length === 0
  const remaining = Math.max(0, results.length - shown)
  const allShown = results.length > 0 && shown >= results.length
  const status = empty
    ? '没有找到匹配的壁纸'
    : active
      ? `筛选出 ${results.length} 张 · 已显示 ${shown} 张`
      : `显示 ${shown} / ${results.length} 张`

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSearchSubmit(queryDraft)
  }

  return (
    <section className="section library" id="gallery" aria-labelledby="galleryTitle">
      <div className="wrap">
        <header className="section-head">
          <div>
            <p className="eyebrow">
              <span>03</span> 全部壁纸 <i>·</i> THE LIBRARY
            </p>
            <h2 id="galleryTitle">
              整座壁纸库，<em>随你挑。</em>
            </h2>
          </div>
          <p className="section-lead">
            两种规格、三种维度、一个关键词。所有条件可以叠着用：先选手机或电脑，再选题材、色系与风格，把 {works.length}
            张慢慢收窄到刚好想要的那一张。
          </p>
        </header>

        <div className="library-bar" aria-label="壁纸筛选区">
          <div className="lib-top">
            <div className="device-tabs" id="deviceTabs" role="group" aria-label="按设备规格筛选">
              {DEVICE_TABS.map((tab) => {
                const on = filter.device === tab.id
                return (
                  <button
                    key={tab.id}
                    className={`device-tab${on ? ' is-active' : ''}`}
                    type="button"
                    data-device={tab.id}
                    aria-pressed={on}
                    aria-label={tab.aria}
                    onClick={() => onFilterChange({ device: tab.id })}
                  >
                    {tab.label} <span>{tab.count}</span>
                  </button>
                )
              })}
            </div>

            <form className="lib-search" id="gallerySearch" role="search" onSubmit={handleSearch}>
              <SearchIcon />
              <label className="sr-only" htmlFor="searchInput">
                在壁纸库里搜索
              </label>
              <input
                id="searchInput"
                name="q"
                type="search"
                placeholder="搜壁纸：极光、玄猫、留白…"
                autoComplete="off"
                enterKeyHint="search"
                maxLength={QUERY_MAX_LENGTH}
                value={queryDraft}
                onChange={(event) => onQueryDraft(event.target.value)}
              />
              <button type="submit">搜索</button>
            </form>

            <label className="sort-box" htmlFor="sortSelect">
              <span>排序</span>
              <select
                id="sortSelect"
                name="sort"
                value={filter.sort}
                onChange={(event) => onFilterChange({ sort: event.target.value as SortId })}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              className="clear-btn"
              id="clearFilters"
              type="button"
              hidden={!active}
              onClick={onClear}
            >
              清空筛选
            </button>
          </div>

          <div className="filter-row">
            <span className="filter-label">题材</span>
            <div className="chip-set" id="categoryChips" role="group" aria-label="按题材筛选">
              <button
                className={`chip${filter.category === 'all' ? ' is-active' : ''}`}
                type="button"
                data-value="all"
                aria-pressed={filter.category === 'all'}
                aria-label={`全部题材，共 ${TOTAL_WORKS} 张`}
                onClick={() => onFilterChange({ category: 'all' })}
              >
                全部
                <span>{pad2(TOTAL_WORKS)}</span>
              </button>
              {categories.map((category) => {
                const on = filter.category === category.id
                const count = CATEGORY_COUNTS[category.id] ?? 0
                return (
                  <button
                    key={category.id}
                    className={`chip${on ? ' is-active' : ''}`}
                    type="button"
                    data-value={category.id}
                    aria-pressed={on}
                    aria-label={`${category.name}，共 ${count} 张`}
                    onClick={() => onFilterChange({ category: category.id })}
                  >
                    {category.name}
                    <span>{pad2(count)}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="filter-row filter-row--split">
            <div className="filter-pair">
              <span className="filter-label">色系</span>
              <div className="color-set" id="colorChips" role="group" aria-label="按色系筛选">
                <button
                  className={`chip color-chip${filter.color === 'all' ? ' is-active' : ''}`}
                  type="button"
                  data-value="all"
                  aria-pressed={filter.color === 'all'}
                  aria-label={`全部色系，共 ${TOTAL_WORKS} 张`}
                  onClick={() => onFilterChange({ color: 'all' })}
                >
                  全部
                  <span>{pad2(TOTAL_WORKS)}</span>
                </button>
                {colors.map((color) => {
                  const on = filter.color === color.id
                  const count = COLOR_COUNTS[color.id] ?? 0
                  return (
                    <button
                      key={color.id}
                      className={`chip color-chip${on ? ' is-active' : ''}`}
                      type="button"
                      data-value={color.id}
                      aria-pressed={on}
                      aria-label={`${color.name}，共 ${count} 张`}
                      onClick={() => onFilterChange({ color: color.id })}
                    >
                      <i className="swatch" style={{ background: color.swatch }} aria-hidden="true"></i>
                      {color.name}
                      <span>{pad2(count)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="filter-pair">
              <span className="filter-label">风格</span>
              <div className="chip-set" id="styleChips" role="group" aria-label="按风格筛选">
                <button
                  className={`chip${filter.style === 'all' ? ' is-active' : ''}`}
                  type="button"
                  data-value="all"
                  aria-pressed={filter.style === 'all'}
                  aria-label={`全部风格，共 ${TOTAL_WORKS} 张`}
                  onClick={() => onFilterChange({ style: 'all' })}
                >
                  全部
                  <span>{pad2(TOTAL_WORKS)}</span>
                </button>
                {styles.map((style) => {
                  const on = filter.style === style.id
                  const count = STYLE_COUNTS[style.id] ?? 0
                  return (
                    <button
                      key={style.id}
                      className={`chip${on ? ' is-active' : ''}`}
                      type="button"
                      data-value={style.id}
                      aria-pressed={on}
                      aria-label={`${style.name}，共 ${count} 张`}
                      onClick={() => onFilterChange({ style: style.id })}
                    >
                      {style.name}
                      <span>{pad2(count)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="gallery-meta">
          <p id="galleryStatus" aria-live="polite">
            {status}
          </p>
          <p className="gallery-hint">
            点击任意一张看大图，在详情里可直接下载 · 按 <kbd>/</kbd> 快搜
          </p>
        </div>

        <div
          className="work-grid"
          id="galleryGrid"
          ref={gridRef}
          hidden={empty}
          data-count={results.length}
          data-shown={shown}
        >
          {visible.map((work, index) => {
            const liked = likedSlugs.has(work.slug)
            const pending = pendingLikes.has(work.slug)
            const cat = categoryMap[work.category]
            const shortDev = work.device === 'phone' ? '手机' : '电脑'
            return (
              <article
                className="work-card"
                key={work.slug}
                data-slug={work.slug}
                data-device={work.device}
                style={{ '--i': index } as CSSProperties}
              >
                <WorkLink
                  slug={work.slug}
                  onOpen={onOpen}
                  className="work-open"
                  ariaLabel={`查看壁纸《${work.title}》详情`}
                >
                  <span className="work-media">
                    <img src={work.thumb} alt={work.alt} loading="lazy" decoding="async" />
                    <span className="work-no" aria-hidden="true">
                      NO. {WORK_NO.get(work.slug) ?? '00'}
                    </span>
                    <span className="work-device">
                      {shortDev} · {work.ratio}
                    </span>
                    <span className="work-dots" aria-hidden="true">
                      {work.colors.slice(0, 3).map((colorId) => {
                        const swatch = colorMap[colorId]?.swatch
                        return swatch ? <i key={colorId} style={{ background: swatch }}></i> : null
                      })}
                    </span>
                  </span>
                  <div className="work-body">
                    <h3 className="work-title">{work.title}</h3>
                    <p className="work-sub">{work.sub}</p>
                    <p className="work-meta">
                      <span className="meta-cat">{cat ? cat.name : ''}</span>
                      <span className="meta-dot" aria-hidden="true">
                        ·
                      </span>
                      <span>{work.author}</span>
                      <span className="meta-dot" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        {shortDev} {work.ratio}
                      </span>
                    </p>
                  </div>
                </WorkLink>
                <button
                  className={`like-btn${liked ? ' is-liked' : ''}`}
                  type="button"
                  data-like={work.slug}
                  aria-pressed={liked}
                  aria-label={`${liked ? '取消喜欢' : '喜欢'}《${work.title}》`}
                  aria-busy={pending || undefined}
                  disabled={pending}
                  onClick={() => onToggleLike(work.slug)}
                >
                  <HeartIcon />
                  <span className="like-count">{formatCount(likeCountOf(work, counts))}</span>
                </button>
              </article>
            )
          })}
        </div>

        <div className="gallery-empty" id="galleryEmpty" hidden={!empty}>
          <span className="empty-glyph" aria-hidden="true">
            空
          </span>
          <h3>这一格，暂时没有壁纸。</h3>
          <p>换个关键词，或者放宽一个筛选条件试试。</p>
          <button className="btn-line" id="emptyReset" type="button" onClick={onResetEmpty}>
            重置全部筛选
          </button>
        </div>

        <div className="gallery-foot">
          <button
            className="load-more"
            id="loadMore"
            type="button"
            hidden={empty || !remaining}
            onClick={onLoadMore}
          >
            加载更多壁纸 <span id="loadMoreHint">还有 {remaining} 张</span>
          </button>
          <p className="gallery-end" id="galleryEnd" hidden={!allShown}>
            全部看完了 · 共 <span id="galleryEndCount">{results.length}</span> 张
          </p>
        </div>
      </div>
    </section>
  )
}
