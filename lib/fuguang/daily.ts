import rawIndex from '@/data/fuguang/daily/index.json'
import { getWork } from './data'
import type { Work } from './types'

/**
 * 「浮光宇宙-今日主题」数据层（构建期静态）。
 *
 * - 作品归 works.json，主题归 data/fuguang/daily/<date>.json；两边用 slug 关联。
 * - index.json 由 scripts/build-daily-index.mjs 生成，只收 status==="approved" 且非 demo 的条目；
 *   本文件再做一次防御性过滤，draft 永不进构建。
 * - 当天没有条目时回退「最近一期」并标 isFallback；一条 approved 都没有时返回 undefined（页面不渲染该区块）。
 * - 2026-12-18 起每日双轨（12 原创 + 20 参考二创），当日没有可靠黄历/诗词来源时 calendar/poem 缺省，
 *   由 tracks 两张「今日上新」说明卡交代当日构成——不编造黄历，也不把参考二创算进今日原创 12 张。
 */
export const DAILY_TIMEZONE = 'Asia/Shanghai' as const

export interface DailyPoemLine {
  text: string
  title: string
  author: string
  source: string
}

export interface DailyCalendar {
  solar: string
  lunar: string
  ganzhi: string
  yi: string[]
  ji: string[]
  source: string
  card: string
}

/** 无黄历/诗词来源时的「今日上新」说明卡（如：今日原创 12 张 / 今日同场 参考二创 20 张）。 */
export interface DailyTrack {
  key: string
  label: string
  labelEn: string
  count: string
  countUnit: string
  title: string
  desc: string
  href: string
  linkLabel: string
}

export interface DailyEntry {
  date: string
  theme: string
  headline: string
  intro: string
  /** 可选：老黄历。无可靠来源时缺省（页面不渲染黄历，也不编造）。 */
  calendar?: DailyCalendar | null
  /** 可选：诗词。verified 才展示。 */
  poem?: { lines: DailyPoemLine[]; verified: boolean } | null
  /** 可选：无黄历/诗词时的「今日上新」说明卡。 */
  tracks?: DailyTrack[]
  works: string[]
  release?: string
  status: 'draft' | 'approved'
  demo?: boolean
  updatedAt?: string
}

interface DailyIndex {
  generatedAt: string
  entries: DailyEntry[]
}

const index = rawIndex as unknown as DailyIndex

/** 可公开展示的条目（approved 且非 demo），按日期倒序。 */
export const dailyEntries: DailyEntry[] = index.entries
  .filter((entry) => entry.status === 'approved' && !entry.demo)
  .sort((a, b) => b.date.localeCompare(a.date))

export function dailyAvailable(): boolean {
  return dailyEntries.length > 0
}

export function getDaily(date: string): DailyEntry | undefined {
  return dailyEntries.find((entry) => entry.date === date)
}

/** 按 Asia/Shanghai 返回 YYYY-MM-DD（服务端/客户端时区无关）。 */
export function todayInShanghai(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: DAILY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export interface LatestDaily {
  entry: DailyEntry
  /** true = 今天没有已发布条目，展示的是更早的「最近一期」（页面必须标注日期，不谎称今日）。 */
  isFallback: boolean
}

/** 取「今天」的条目；没有则回退到不晚于今天的最近一期。尚无 approved 条目 → undefined。 */
export function getLatestDaily(today: string = todayInShanghai()): LatestDaily | undefined {
  const exact = getDaily(today)
  if (exact) return { entry: exact, isFallback: false }
  const latest = dailyEntries.find((entry) => entry.date <= today)
  if (!latest) return undefined
  return { entry: latest, isFallback: true }
}

/** 条目引用的 12 张作品（按 works[] 顺序；缺失的 slug 被丢弃，不抛错）。 */
export function getDailyWorks(entry: DailyEntry): Work[] {
  return entry.works.map((slug) => getWork(slug)).filter((work): work is Work => Boolean(work))
}
