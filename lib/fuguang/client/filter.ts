/**
 * 浮光宇宙 V2 · /explore 客户端筛选模型
 *
 * 纯函数模块（无 React / DOM 依赖），Server Component 与 Client Component 共用：
 * - URL 查询参数 ↔ ExploreFilter
 * - 画廊筛选（设备 × 题材 × 色系 × 风格 × 关键词 × 排序）
 * - 榜单 / 专题 / 计数等派生数据
 *
 * 数据始终来自 lib/fuguang/data.ts 的静态种子；喜欢数由调用方可选传入覆盖。
 */
import {
  categories,
  categoryMap,
  collections,
  colorMap,
  colors,
  dateNumber,
  deviceMap,
  devices,
  styleMap,
  styles,
  works,
} from '@/lib/fuguang/data'
import type {
  CategoryId,
  Collection,
  ColorId,
  DeviceId,
  SortId,
  StyleId,
  Work,
} from '@/lib/fuguang/types'

export const PAGE_SIZE = 12
export const QUERY_MAX_LENGTH = 60
export const RANK_LIMIT = 6

export type DeviceFilter = DeviceId | 'all'
export type CategoryFilter = CategoryId | 'all'
export type ColorFilter = ColorId | 'all'
export type StyleFilter = StyleId | 'all'
export type LikeCounts = Record<string, number>

/** /explore 的完整筛选状态（分页由组件按「筛选指纹」重置）。 */
export interface ExploreFilter {
  device: DeviceFilter
  category: CategoryFilter
  color: ColorFilter
  style: StyleFilter
  query: string
  sort: SortId
}

export const DEFAULT_FILTER: ExploreFilter = {
  device: 'all',
  category: 'all',
  color: 'all',
  style: 'all',
  query: '',
  sort: 'hot',
}

export const SORT_IDS: readonly SortId[] = ['hot', 'new', 'old']
export const DEVICE_FILTER_IDS: readonly DeviceFilter[] = ['all', 'phone', 'desktop']

const CATEGORY_ID_SET = new Set<string>(categories.map((c) => c.id))
const COLOR_ID_SET = new Set<string>(colors.map((c) => c.id))
const STYLE_ID_SET = new Set<string>(styles.map((s) => s.id))
const DEVICE_ID_SET = new Set<string>(devices.map((d) => d.id))

/* -------------------------------------------------------------------------- */
/*                               URL ↔ filter                                 */
/* -------------------------------------------------------------------------- */

type SearchParamsInput =
  | URLSearchParams
  | Record<string, string | string[] | undefined>
  | undefined
  | null

function readParam(input: SearchParamsInput, key: string): string | undefined {
  if (!input) return undefined
  if (typeof (input as URLSearchParams).get === 'function') {
    const value = (input as URLSearchParams).get(key)
    return value === null ? undefined : value
  }
  const raw = (input as Record<string, string | string[] | undefined>)[key]
  if (Array.isArray(raw)) return raw[0]
  return typeof raw === 'string' ? raw : undefined
}

/** 把任意 query 值收敛为 0..60 个字符（按 Unicode 码点计数，避免截断代理对）。 */
export function cleanQuery(value: string): string {
  const trimmed = value.replace(/\s+/g, ' ').trim()
  const chars = Array.from(trimmed)
  return chars.length > QUERY_MAX_LENGTH ? chars.slice(0, QUERY_MAX_LENGTH).join('').trimEnd() : trimmed
}

/** 解析 URL 查询参数；非法值回退默认（不抛错，保证页面永远可渲染）。 */
export function parseExploreSearchParams(input: SearchParamsInput): ExploreFilter {
  const device = readParam(input, 'device')
  const category = readParam(input, 'category')
  const color = readParam(input, 'color')
  const style = readParam(input, 'style')
  const sort = readParam(input, 'sort')
  const query = readParam(input, 'q') ?? readParam(input, 'query') ?? ''

  return {
    device: device && DEVICE_ID_SET.has(device) ? (device as DeviceId) : 'all',
    category: category && CATEGORY_ID_SET.has(category) ? (category as CategoryId) : 'all',
    color: color && COLOR_ID_SET.has(color) ? (color as ColorId) : 'all',
    style: style && STYLE_ID_SET.has(style) ? (style as StyleId) : 'all',
    query: cleanQuery(query),
    sort: sort && (SORT_IDS as readonly string[]).includes(sort) ? (sort as SortId) : 'hot',
  }
}

/**
 * 序列化为规范查询串（不带 `?`）。默认值省略；顺序固定为
 * category → device → color → style → q → sort。
 */
export function buildExploreQuery(filter: ExploreFilter): string {
  const params = new URLSearchParams()
  if (filter.category !== 'all') params.set('category', filter.category)
  if (filter.device !== 'all') params.set('device', filter.device)
  if (filter.color !== 'all') params.set('color', filter.color)
  if (filter.style !== 'all') params.set('style', filter.style)
  const q = cleanQuery(filter.query)
  if (q) params.set('q', q)
  if (filter.sort !== 'hot') params.set('sort', filter.sort)
  return params.toString()
}

export function hasActiveFilter(filter: ExploreFilter): boolean {
  return (
    filter.device !== 'all' ||
    filter.category !== 'all' ||
    filter.color !== 'all' ||
    filter.style !== 'all' ||
    cleanQuery(filter.query) !== ''
  )
}

/** 排序是否偏离默认值（排序不算「筛选条件」，但属于需要清空的状态）。 */
export function isSortChanged(filter: ExploreFilter): boolean {
  return filter.sort !== 'hot'
}

/** 两个筛选状态的「条件指纹」（不含排序/分页），用于判断分页是否应重置。 */
export function filterFingerprint(filter: ExploreFilter): string {
  return [filter.device, filter.category, filter.color, filter.style, cleanQuery(filter.query).toLowerCase()].join('|')
}

/* -------------------------------------------------------------------------- */
/*                               Like counts                                  */
/* -------------------------------------------------------------------------- */

/** 某作品的有效喜欢数：优先用服务端合并后的 counts，缺失时回退种子 likes。 */
export function likeCountOf(work: Work, counts?: LikeCounts | null): number {
  const value = counts?.[work.slug]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return work.likes
}

/* -------------------------------------------------------------------------- */
/*                              Search haystack                               */
/* -------------------------------------------------------------------------- */

/** slug → 小写搜索文本（title/sub/desc/tags/author + 对应中文分类名/色系名/风格名等）。 */
const HAYSTACK: Map<string, string> = (() => {
  const map = new Map<string, string>()
  for (const work of works) {
    const category = categoryMap[work.category]
    const device = deviceMap[work.device]
    const parts: Array<string | undefined> = [
      work.slug,
      work.title,
      work.sub,
      work.desc,
      work.author,
      work.role,
      work.date,
      ...work.tags,
      category?.name,
      category?.en,
      device?.name,
      device?.en,
      device?.line,
      work.ratio,
      work.res,
      work.legacy ? '旧藏 回归' : '',
      work.featured ? '精选 编辑推荐' : '',
      ...work.colors.flatMap((id) => [id, colorMap[id]?.name]),
      ...work.styles.flatMap((id) => [id, styleMap[id]?.name]),
      ...(work.device === 'phone' ? ['手机壁纸', '手机', '竖屏'] : ['电脑壁纸', '电脑', '桌面', '横屏']),
    ]
    map.set(work.slug, parts.filter(Boolean).join(' ').toLowerCase())
  }
  return map
})()

/** 关键词拆成 AND 词元（大小写不敏感、空白分隔）。 */
export function queryTokens(query: string): string[] {
  return cleanQuery(query).toLowerCase().split(/\s+/).filter(Boolean)
}

/* -------------------------------------------------------------------------- */
/*                           Filtering & sorting                              */
/* -------------------------------------------------------------------------- */

function compareSlug(a: Work, b: Work): number {
  return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0
}

/** 返回按指定排序的新数组（不改入参）。 */
export function sortWorks(list: readonly Work[], sort: SortId, counts?: LikeCounts | null): Work[] {
  const sorted = [...list]
  const likes = (work: Work) => likeCountOf(work, counts)
  if (sort === 'new') {
    sorted.sort(
      (a, b) =>
        dateNumber(b.date) - dateNumber(a.date) ||
        likes(b) - likes(a) ||
        compareSlug(a, b),
    )
  } else if (sort === 'old') {
    sorted.sort(
      (a, b) =>
        dateNumber(a.date) - dateNumber(b.date) ||
        likes(b) - likes(a) ||
        compareSlug(a, b),
    )
  } else {
    sorted.sort((a, b) => likes(b) - likes(a) || compareSlug(a, b))
  }
  return sorted
}

/** 应用全部筛选（设备精确、题材精确、色系/风格命中其一、关键词 AND 包含）并排序。 */
export function filterWorks(filter: ExploreFilter, counts?: LikeCounts | null): Work[] {
  const tokens = queryTokens(filter.query)
  const result = works.filter((work) => {
    if (filter.device !== 'all' && work.device !== filter.device) return false
    if (filter.category !== 'all' && work.category !== filter.category) return false
    if (filter.color !== 'all' && !work.colors.includes(filter.color)) return false
    if (filter.style !== 'all' && !work.styles.includes(filter.style)) return false
    if (tokens.length > 0) {
      const haystack = HAYSTACK.get(work.slug) ?? ''
      for (const token of tokens) {
        if (!haystack.includes(token)) return false
      }
    }
    return true
  })
  return sortWorks(result, filter.sort, counts)
}

/** 人气榜：按有效喜欢数降序、可按设备过滤，取前 N（默认 6）。 */
export function getRankedWorks(
  device: DeviceFilter,
  counts?: LikeCounts | null,
  limit: number = RANK_LIMIT,
): Work[] {
  const pool = device === 'all' ? works : works.filter((w) => w.device === device)
  return sortWorks(pool, 'hot', counts).slice(0, limit)
}

/** 专题对应的筛选状态（在其上叠加专题 filter）。 */
export function filterForCollection(collection: Collection): ExploreFilter {
  return {
    ...DEFAULT_FILTER,
    category: collection.filter.category ?? 'all',
    color: collection.filter.color ?? 'all',
  }
}

/** 专题匹配的作品数（「19 / 9 / 9 张」之类，由数据实时计算）。 */
export function collectionCount(collection: Collection): number {
  return filterWorks(filterForCollection(collection)).length
}

export const COLLECTION_COUNTS: Record<string, number> = Object.fromEntries(
  collections.map((collection) => [collection.id, collectionCount(collection)]),
)

/* -------------------------------------------------------------------------- */
/*                             Derived counts                                 */
/* -------------------------------------------------------------------------- */

export const TOTAL_WORKS = works.length
export const LEGACY_COUNT = works.filter((w) => w.legacy).length

export const DEVICE_COUNTS: Record<DeviceId, number> = {
  phone: works.filter((w) => w.device === 'phone').length,
  desktop: works.filter((w) => w.device === 'desktop').length,
}

export const CATEGORY_COUNTS: Record<string, number> = Object.fromEntries(
  categories.map((category) => [category.id, works.filter((w) => w.category === category.id).length]),
)

export const COLOR_COUNTS: Record<string, number> = Object.fromEntries(
  colors.map((color) => [color.id, works.filter((w) => w.colors.includes(color.id)).length]),
)

export const STYLE_COUNTS: Record<string, number> = Object.fromEntries(
  styles.map((style) => [style.id, works.filter((w) => w.styles.includes(style.id)).length]),
)

/** 类目名列表（用于详情规格展示）。 */
export function workColorNames(work: Work): string {
  return work.colors.map((id) => colorMap[id]?.name ?? id).join(' / ')
}

export function workStyleNames(work: Work): string {
  return work.styles.map((id) => styleMap[id]?.name ?? id).join(' / ')
}

export function workDeviceLabel(work: Work): string {
  const device = deviceMap[work.device]
  return device ? `${device.name.replace('壁纸', '')} · ${work.ratio}` : work.ratio
}

/**
 * 详情弹层的轮播序列：
 * - 若当前作品属于「当前筛选的完整结果」，用完整筛选列表（不受已加载 12 张限制）；
 * - 否则（来自今日精选 / 人气榜）用全库人气榜顺序。
 */
export function dialogSequence(
  slug: string,
  filteredFull: readonly Work[],
  counts?: LikeCounts | null,
): Work[] {
  if (filteredFull.some((w) => w.slug === slug)) return [...filteredFull]
  return sortWorks(works, 'hot', counts)
}
