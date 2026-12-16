/**
 * 浮光宇宙 V2 — 本地 JSON 持久化 store（仅服务端使用）
 *
 * 设计要点（对应 IMPLEMENTATION-BRIEF §3）：
 * - 数据目录：默认 `<cwd>/.data/fuguang`，可用环境变量 `FUGUANG_DATA_DIR` 覆盖（绝对/相对路径均可，相对路径按 cwd 解析）。
 * - 每个文件独立、整文件读写：likes.json / downloads.json / submissions.json；
 *   投稿限流桶按 IP 分文件存于 `rate-limit/<hash>.json`（见文末，不再整表重写 rate-limit.json）。
 * - 写入一律「同目录临时文件 → fsync → rename 覆盖」的同步原子写，不会产生半截 JSON。
 * - 单进程本地应用：读改写全程同步（中间不 await），同一事件循环内天然串行、不会丢更新；
 *   不提供跨进程文件锁（本地 next dev / next start 单进程运行即可；不要在多个进程间共享同一数据目录做写入压测）。
 * - 静态种子数据来自 lib/fuguang/data.ts（只读）；有效喜欢数 = 种子 likes + 该 slug 的唯一访客 ID 数。
 */
import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import path from 'node:path'
import { categoryMap, colorMap, dateNumber, styleMap, works } from './data'
import type { Work } from './types'
import type { SubmissionPayload, WorksQuery } from './validation'

/* -------------------------------------------------------------------------- */
/*                                  常量                                       */
/* -------------------------------------------------------------------------- */

export const STORE_VERSION = 1
export const LIKES_FILE = 'likes.json'
export const DOWNLOADS_FILE = 'downloads.json'
export const SUBMISSIONS_FILE = 'submissions.json'
/** 旧版单文件限流表（已停用，仅 reset 清理时识别；新版见 RATE_LIMIT_DIR）。 */
export const RATE_LIMIT_FILE = 'rate-limit.json'

/** 同 IP 每窗口允许的投稿次数 / 窗口长度。 */
export const SUBMISSION_LIMIT = 5
export const SUBMISSION_WINDOW_MS = 60_000
/** 投稿限流桶目录（位于数据目录下）：每个 IP 哈希一个 `<key>.json` 文件。 */
export const RATE_LIMIT_DIR = 'rate-limit'
/** 同时保留的限流桶上限；超过后先清过期桶，再按最久未写（LRU）淘汰。 */
export const MAX_RATE_LIMIT_BUCKETS = 256

const SLUG_KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_STORED_VISITOR_IDS_PER_WORK = 100_000

/* -------------------------------------------------------------------------- */
/*                                  错误类型                                    */
/* -------------------------------------------------------------------------- */

export class StoreError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'StoreError'
    this.code = code
  }
}

function errnoCode(err: unknown): string | undefined {
  if (err !== null && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code
    return typeof code === 'string' ? code : undefined
  }
  return undefined
}

/* -------------------------------------------------------------------------- */
/*                                  数据目录                                    */
/* -------------------------------------------------------------------------- */

/** 本地数据目录：`FUGUANG_DATA_DIR` 优先，否则 `<cwd>/.data/fuguang`。 */
export function getDataDir(): string {
  const override = process.env.FUGUANG_DATA_DIR
  if (typeof override === 'string' && override.trim() !== '') {
    return path.resolve(override.trim())
  }
  return path.join(process.cwd(), '.data', 'fuguang')
}

/* -------------------------------------------------------------------------- */
/*                              原子读写基础件                                  */
/* -------------------------------------------------------------------------- */

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}

function readJsonFile(filename: string): unknown | undefined {
  // 本地回退 store 的路径是运行期数据目录；告诉 Turbopack 不要按这些动态路径追踪整项目文件。
  const file = path.join(/* turbopackIgnore: true */ getDataDir(), filename)
  let raw: string
  try {
    raw = readFileSync(/* turbopackIgnore: true */ file, 'utf8')
  } catch (err) {
    if (errnoCode(err) === 'ENOENT') return undefined
    throw err
  }
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1) // 容忍 BOM
  if (raw.trim() === '') return undefined
  try {
    return JSON.parse(raw) as unknown
  } catch {
    throw new StoreError('STORE_CORRUPT', `本地数据文件 ${filename} 不是合法 JSON，请修复或重置本地数据`)
  }
}

function sleepSync(ms: number): void {
  const sab = new SharedArrayBuffer(4)
  Atomics.wait(new Int32Array(sab), 0, 0, ms)
}

/** Windows 上文件被杀毒/索引器短暂占用时 rename 可能抛 EPERM/EBUSY：小步重试。 */
function renameWithRetry(from: string, to: string): void {
  const retryable = new Set(['EPERM', 'EACCES', 'EBUSY'])
  let lastError: unknown
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      renameSync(from, to)
      return
    } catch (err) {
      lastError = err
      const code = errnoCode(err)
      if (!code || !retryable.has(code)) break
      sleepSync(10 * (attempt + 1))
    }
  }
  throw lastError
}

/**
 * 同步原子写：同目录临时文件 `.<name>.<pid>.<rand>.tmp` → 写入 → fsync → rename 覆盖目标。
 * 目标文件永远不会处于「写了一半」的状态；失败会清理临时文件并抛出原错误。
 */
function writeJsonAtomic(filename: string, data: unknown): void {
  writeJsonAtomicAt(getDataDir(), filename, data)
}

/** 同 writeJsonAtomic，但写入指定目录（限流桶目录用）。 */
function writeJsonAtomicAt(dir: string, filename: string, data: unknown): void {
  mkdirSync(dir, { recursive: true })
  const target = path.join(dir, filename)
  const tmp = path.join(dir, `.${filename}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`)
  const payload = `${JSON.stringify(data, null, 2)}\n`
  let fd: number | null = null
  try {
    fd = openSync(tmp, 'wx', 0o600)
    writeFileSync(fd, payload, 'utf8')
    try {
      fsyncSync(fd)
    } catch {
      /* 某些文件系统不支持 fsync：尽力而为，不阻断写入 */
    }
    closeSync(fd)
    fd = null
    renameWithRetry(tmp, target)
  } catch (err) {
    if (fd !== null) {
      try {
        closeSync(fd)
      } catch {
        /* ignore */
      }
    }
    try {
      unlinkSync(tmp)
    } catch {
      /* ignore */
    }
    throw err
  }
}

/* -------------------------------------------------------------------------- */
/*                                  作品查找                                    */
/* -------------------------------------------------------------------------- */

/** 安全的 slug 查找：只认 works 静态数组里的 slug（不会命中 Object.prototype 上的键）。 */
export function findWork(slug: string): Work | undefined {
  if (typeof slug !== 'string' || slug.length === 0 || slug.length > 80) return undefined
  return works.find((work) => work.slug === slug)
}

/** 全部作品的 slug（固定顺序，与 data 一致）。 */
export function allSlugs(): string[] {
  return works.map((work) => work.slug)
}

/* -------------------------------------------------------------------------- */
/*                                likes.json                                   */
/* -------------------------------------------------------------------------- */

/**
 * likes.json 结构：
 *   { "version": 1, "bySlug": { "<slug>": ["<visitor-uuid>", ...] } }
 * 只保存「访客追加」部分；种子 likes 永远来自 data.ts，不落盘、不被改写。
 */
interface LikesState {
  bySlug: Record<string, string[]>
}

function normaliseLikes(parsed: unknown): LikesState {
  const empty: LikesState = { bySlug: {} }
  if (parsed === undefined) return empty
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new StoreError('STORE_CORRUPT', 'likes.json 结构不合法，请修复或重置本地数据')
  }
  const raw = (parsed as { bySlug?: unknown }).bySlug
  if (raw === undefined) return empty
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new StoreError('STORE_CORRUPT', 'likes.json 的 bySlug 字段结构不合法，请修复或重置本地数据')
  }
  const bySlug: Record<string, string[]> = {}
  for (const [slug, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!SLUG_KEY_RE.test(slug)) continue
    if (!Array.isArray(value)) continue
    const seen = new Set<string>()
    const ids: string[] = []
    for (const id of value) {
      if (typeof id !== 'string') continue
      const clean = id.trim().slice(0, 80)
      if (clean === '' || seen.has(clean)) continue
      seen.add(clean)
      ids.push(clean)
      if (ids.length >= MAX_STORED_VISITOR_IDS_PER_WORK) break
    }
    if (ids.length > 0) bySlug[slug] = ids
  }
  return { bySlug }
}

function readLikes(): LikesState {
  return normaliseLikes(readJsonFile(LIKES_FILE))
}

function writeLikes(state: LikesState): void {
  writeJsonAtomic(LIKES_FILE, { version: STORE_VERSION, bySlug: state.bySlug })
}

/** 全部 slug 的有效喜欢数（种子 + 本地访客追加）。 */
export function getLikeCounts(): Record<string, number> {
  const { bySlug } = readLikes()
  const counts: Record<string, number> = {}
  for (const work of works) {
    const ids = hasOwn(bySlug, work.slug) ? bySlug[work.slug] : []
    counts[work.slug] = work.likes + ids.length
  }
  return counts
}

/** `/api/me`：一次读取 likes.json，同时得到有效计数与当前访客的已赞列表。 */
export function getMe(visitorId: string): { likedSlugs: string[]; counts: Record<string, number> } {
  const { bySlug } = readLikes()
  const likedSlugs: string[] = []
  const counts: Record<string, number> = {}
  for (const work of works) {
    const ids = hasOwn(bySlug, work.slug) ? bySlug[work.slug] : []
    counts[work.slug] = work.likes + ids.length
    if (ids.includes(visitorId)) likedSlugs.push(work.slug)
  }
  return { likedSlugs, counts }
}

export interface LikeResult {
  slug: string
  liked: boolean
  likes: number
}

/**
 * 幂等增删喜欢：like=true 添加访客 ID，like=false 移除；重复调用不会重复计数。
 * 返回操作后的 liked 状态与有效喜欢数；未知 slug 返回 undefined。
 */
export function setLike(slug: string, visitorId: string, like: boolean): LikeResult | undefined {
  const work = findWork(slug)
  if (!work) return undefined
  const state = readLikes()
  const current = hasOwn(state.bySlug, slug) ? state.bySlug[slug] : []
  const ids = new Set(current)
  const had = ids.has(visitorId)
  let changed = false
  if (like && !had) {
    ids.add(visitorId)
    changed = true
  } else if (!like && had) {
    ids.delete(visitorId)
    changed = true
  }
  if (changed) {
    if (ids.size === 0) {
      delete state.bySlug[slug]
    } else {
      state.bySlug[slug] = Array.from(ids)
    }
    writeLikes(state)
  }
  return { slug, liked: ids.has(visitorId), likes: work.likes + ids.size }
}

/* -------------------------------------------------------------------------- */
/*                              downloads.json                                 */
/* -------------------------------------------------------------------------- */

/** downloads.json 结构： { "version": 1, "counts": { "<slug>": <非负整数> } } */
interface DownloadsState {
  counts: Record<string, number>
}

function normaliseDownloads(parsed: unknown): DownloadsState {
  const empty: DownloadsState = { counts: {} }
  if (parsed === undefined) return empty
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new StoreError('STORE_CORRUPT', 'downloads.json 结构不合法，请修复或重置本地数据')
  }
  const raw = (parsed as { counts?: unknown }).counts
  if (raw === undefined) return empty
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new StoreError('STORE_CORRUPT', 'downloads.json 的 counts 字段结构不合法，请修复或重置本地数据')
  }
  const counts: Record<string, number> = {}
  for (const [slug, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!SLUG_KEY_RE.test(slug)) continue
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) continue
    counts[slug] = value
  }
  return { counts }
}

function readDownloads(): DownloadsState {
  return normaliseDownloads(readJsonFile(DOWNLOADS_FILE))
}

function writeDownloads(state: DownloadsState): void {
  writeJsonAtomic(DOWNLOADS_FILE, { version: STORE_VERSION, counts: state.counts })
}

/** 某作品累计下载次数（无记录为 0）。 */
export function getDownloads(slug: string): number {
  const { counts } = readDownloads()
  return hasOwn(counts, slug) ? counts[slug] : 0
}

/** 下载计数 +1，返回自增后的值；未知 slug 返回 undefined 且不写盘。 */
export function recordDownload(slug: string): number | undefined {
  const work = findWork(slug)
  if (!work) return undefined
  const state = readDownloads()
  const next = (hasOwn(state.counts, slug) ? state.counts[slug] : 0) + 1
  state.counts[slug] = next
  writeDownloads(state)
  return next
}

/* -------------------------------------------------------------------------- */
/*                             GET /api/works/[slug]                          */
/* -------------------------------------------------------------------------- */

export interface WorkDetail {
  work: Work
  likes: number
  downloads: number
}

/** 详情：work 内 likes 为合并后的有效值；未知 slug 返回 undefined。 */
export function getWorkDetail(slug: string): WorkDetail | undefined {
  const work = findWork(slug)
  if (!work) return undefined
  const { bySlug } = readLikes()
  const ids = hasOwn(bySlug, slug) ? bySlug[slug] : []
  const likes = work.likes + ids.length
  const { counts } = readDownloads()
  const downloads = hasOwn(counts, slug) ? counts[slug] : 0
  return { work: { ...work, likes }, likes, downloads }
}

/* -------------------------------------------------------------------------- */
/*                              GET /api/works 列表                            */
/* -------------------------------------------------------------------------- */

export interface WorksPage {
  items: Work[]
  total: number
  page: number
  limit: number
  hasMore: boolean
}

function normaliseSearch(value: string): string {
  return value.normalize('NFKC').toLowerCase()
}

/**
 * 筛选 + 排序 + 分页。
 * - device/category 精确命中；color/style 命中作品的多值数组之一。
 * - q：对 title/sub/desc/tags/author + 中文分类名/色系名/风格名 做大小写不敏感包含匹配（NFKC 归一）。
 * - sort：hot = 有效 likes 降序；new = date 新→旧；old = 旧→新（同值保持 data 原始顺序，稳定排序）。
 */
export function listWorks(query: WorksQuery): WorksPage {
  const { bySlug } = readLikes()
  const effectiveLikes = (work: Work): number =>
    work.likes + (hasOwn(bySlug, work.slug) ? bySlug[work.slug].length : 0)

  const needle = query.q ? normaliseSearch(query.q) : ''

  const filtered = works.filter((work) => {
    if (query.device && work.device !== query.device) return false
    if (query.category && work.category !== query.category) return false
    if (query.color && !work.colors.includes(query.color)) return false
    if (query.style && !work.styles.includes(query.style)) return false
    if (needle) {
      const haystack = normaliseSearch(
        [
          work.title,
          work.sub,
          work.desc,
          ...work.tags,
          work.author,
          categoryMap[work.category]?.name ?? '',
          ...work.colors.map((id) => colorMap[id]?.name ?? ''),
          ...work.styles.map((id) => styleMap[id]?.name ?? ''),
        ].join('\n'),
      )
      if (!haystack.includes(needle)) return false
    }
    return true
  })

  const sorted = filtered.slice()
  if (query.sort === 'hot') {
    sorted.sort((a, b) => effectiveLikes(b) - effectiveLikes(a))
  } else if (query.sort === 'new') {
    sorted.sort((a, b) => dateNumber(b.date) - dateNumber(a.date))
  } else {
    sorted.sort((a, b) => dateNumber(a.date) - dateNumber(b.date))
  }

  const total = sorted.length
  const start = (query.page - 1) * query.limit
  const pageItems = start < total ? sorted.slice(start, start + query.limit) : []
  const items = pageItems.map((work) => ({ ...work, likes: effectiveLikes(work) }))
  return {
    items,
    total,
    page: query.page,
    limit: query.limit,
    hasMore: start + items.length < total,
  }
}

/* -------------------------------------------------------------------------- */
/*                              submissions.json                              */
/* -------------------------------------------------------------------------- */

export interface SubmissionRecord {
  id: string
  name: string
  email: string
  link?: string
  note?: string
  createdAt: string
}

/** submissions.json 结构： { "version": 1, "items": [SubmissionRecord, ...] }（只增；无任何读取接口对外暴露） */
interface SubmissionsState {
  items: SubmissionRecord[]
}

function normaliseSubmissions(parsed: unknown): SubmissionsState {
  const empty: SubmissionsState = { items: [] }
  if (parsed === undefined) return empty
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new StoreError('STORE_CORRUPT', 'submissions.json 结构不合法，请修复或重置本地数据')
  }
  const raw = (parsed as { items?: unknown }).items
  if (raw === undefined) return empty
  if (!Array.isArray(raw)) {
    throw new StoreError('STORE_CORRUPT', 'submissions.json 的 items 字段结构不合法，请修复或重置本地数据')
  }
  // 保留已有记录（不丢数据），只确保是对象数组。
  const items = raw.filter(
    (item): item is SubmissionRecord => item !== null && typeof item === 'object' && !Array.isArray(item),
  )
  return { items }
}

/**
 * 追加一条投稿并落盘，返回生成的记录（含 UUID id 与 ISO createdAt）。
 * 注意：此函数只由 POST /api/submissions 内部调用，没有任何列表/查询 API 暴露。
 */
export function createSubmission(payload: SubmissionPayload): SubmissionRecord {
  const state = normaliseSubmissions(readJsonFile(SUBMISSIONS_FILE))
  const record: SubmissionRecord = {
    id: randomUUID(),
    name: payload.name,
    email: payload.email,
    createdAt: new Date().toISOString(),
  }
  if (payload.link !== undefined) record.link = payload.link
  if (payload.note !== undefined) record.note = payload.note
  state.items.push(record)
  writeJsonAtomic(SUBMISSIONS_FILE, { version: STORE_VERSION, items: state.items })
  return record
}

/* -------------------------------------------------------------------------- */
/*                         rate-limit/（投稿限流分桶目录）                         */
/* -------------------------------------------------------------------------- */

/**
 * 投稿限流（滑动窗口 60s / 最多 5 次）不再把所有 IP 放进一个 rate-limit.json 整表重写，
 * 而是每个 IP 哈希一个桶文件：`<数据目录>/rate-limit/<sha256(fuguang-submission:ip) 前 32 hex>.json`
 *   内容：{ "timestamps": [epochMs, ...] }（最多 5 个，按时间升序）
 *
 * - 每次允许的尝试只读写「自己那一个桶」：O(1) 小文件原子写，不再每请求重写全表（安全评审写放大项）。
 * - 桶总数上限 MAX_RATE_LIMIT_BUCKETS：每次允许写入后检查；超限时先删已过期桶（mtime 早于窗口起点），
 *   仍超则按 mtime 最旧（最久未使用）淘汰，绝不淘汰当前请求的桶。
 * - 被拒绝（429）的请求不写盘、不记账（不延长封禁）；过期判断在读取桶时按内存时间戳过滤，不依赖整表清理。
 * - 仅存 IP 的 SHA-256 哈希前缀与时间戳（不存明文 IP）。
 * - 旧版单文件 rate-limit.json 已停用、不再读取；resetLocalData / reset-local-data.mjs 会一并清理。
 */
interface RateLimitBucketFile {
  timestamps: number[]
}

const RATE_LIMIT_BUCKET_RE = /^[0-9a-f]{32}\.json$/

function rateLimitBucketDir(): string {
  return path.join(getDataDir(), RATE_LIMIT_DIR)
}

function normaliseBucketTimestamps(value: unknown): number[] {
  let raw: unknown = value
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    raw = (value as { timestamps?: unknown }).timestamps
  }
  if (!Array.isArray(raw)) return []
  return raw
    .filter((t): t is number => typeof t === 'number' && Number.isFinite(t))
    .sort((a, b) => a - b)
    .slice(-SUBMISSION_LIMIT)
}

function readRateLimitBucket(dir: string, key: string): number[] {
  const file = path.join(dir, `${key}.json`)
  let raw: string
  try {
    raw = readFileSync(file, 'utf8')
  } catch (err) {
    if (errnoCode(err) === 'ENOENT') return []
    throw err
  }
  try {
    return normaliseBucketTimestamps(JSON.parse(raw) as unknown)
  } catch {
    // 单个桶损坏按空桶处理（下一次写入原子覆盖）；不影响其它 IP，也不抛 500。
    return []
  }
}

function pruneRateLimitBuckets(dir: string, now: number, keepKey: string): void {
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  const currentFile = `${keepKey}.json`
  const buckets: string[] = []
  for (const name of names) {
    if (name.startsWith('.') && name.endsWith('.tmp')) {
      // 写临时文件时进程崩溃的残留（命名形态由 writeJsonAtomicAt 决定）：顺手清掉。
      try {
        unlinkSync(path.join(dir, name))
      } catch {
        /* ignore */
      }
      continue
    }
    if (RATE_LIMIT_BUCKET_RE.test(name)) buckets.push(name)
  }
  if (buckets.length <= MAX_RATE_LIMIT_BUCKETS) return

  const stats: { name: string; mtimeMs: number }[] = []
  for (const name of buckets) {
    try {
      stats.push({ name, mtimeMs: statSync(path.join(dir, name)).mtimeMs })
    } catch {
      /* 并发删除等：忽略 */
    }
  }
  const expiredBefore = now - SUBMISSION_WINDOW_MS
  const alive: { name: string; mtimeMs: number }[] = []
  for (const entry of stats) {
    // 最晚一次写入都早于窗口起点 → 桶内时间戳全部过期，可直接删（当前桶除外）。
    if (entry.name !== currentFile && entry.mtimeMs < expiredBefore) {
      try {
        unlinkSync(path.join(dir, entry.name))
      } catch {
        /* ignore */
      }
    } else {
      alive.push(entry)
    }
  }
  alive.sort((a, b) => a.mtimeMs - b.mtimeMs)
  let count = alive.length
  for (const entry of alive) {
    if (count <= MAX_RATE_LIMIT_BUCKETS) break
    if (entry.name === currentFile) continue
    try {
      unlinkSync(path.join(dir, entry.name))
      count -= 1
    } catch {
      /* ignore */
    }
  }
}

function rateLimitKey(ip: string): string {
  return createHash('sha256').update(`fuguang-submission:${ip}`, 'utf8').digest('hex').slice(0, 32)
}

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number }

/**
 * 占用一次投稿配额（滑动窗口：最近 60 秒最多 5 次）。
 * - 允许：把本次时间戳写入**该 IP 自己的桶文件**（单文件原子写）并返回 { allowed: true }
 * - 拒绝：不写盘（不记录、不延长封禁），返回需等待的秒数
 * 该函数只做限流判定/记账；是否通过字段校验不影响计数（非法字段同样消耗一次配额）。
 */
export function consumeSubmissionAttempt(ip: string, now: number = Date.now()): RateLimitResult {
  const dir = rateLimitBucketDir()
  const key = rateLimitKey(ip)
  const cutoff = now - SUBMISSION_WINDOW_MS
  const current = readRateLimitBucket(dir, key).filter((t) => t > cutoff && t <= now)

  if (current.length >= SUBMISSION_LIMIT) {
    const oldest = current[0]
    const retryAfterMs = oldest + SUBMISSION_WINDOW_MS - now
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) }
  }

  current.push(now)
  writeJsonAtomicAt(dir, `${key}.json`, { timestamps: current } satisfies RateLimitBucketFile)
  pruneRateLimitBuckets(dir, now, key)
  return { allowed: true }
}

/* -------------------------------------------------------------------------- */
/*                            测试辅助：清除本地数据                             */
/* -------------------------------------------------------------------------- */

/**
 * 删除本 store 管理的全部数据文件与残留临时文件（供测试/重置脚本使用，不删未知文件）。
 * 返回被删除的文件名列表。目录清空后会尝试删除空目录。
 */
export function resetLocalData(): string[] {
  const dir = getDataDir()
  const known = new Set([LIKES_FILE, DOWNLOADS_FILE, SUBMISSIONS_FILE, RATE_LIMIT_FILE])
  let entries: string[]
  try {
    entries = readdirSync(/* turbopackIgnore: true */ dir)
  } catch (err) {
    if (errnoCode(err) === 'ENOENT') return []
    throw err
  }
  const removed: string[] = []
  for (const name of entries) {
    const isKnown = known.has(name)
    const isTmp = name.startsWith('.') && name.endsWith('.tmp')
    if (!isKnown && !isTmp) continue
    try {
      unlinkSync(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ dir, name))
      removed.push(name)
    } catch (err) {
      if (errnoCode(err) !== 'ENOENT') throw err
    }
  }
  // 限流桶目录：只删本模块产生的 `<32hex>.json` 与 `.<...>.tmp`，再尝试删空目录。
  const bucketDir = path.join(dir, RATE_LIMIT_DIR)
  try {
    for (const name of readdirSync(/* turbopackIgnore: true */ bucketDir)) {
      const isBucket = RATE_LIMIT_BUCKET_RE.test(name)
      const isTmp = name.startsWith('.') && name.endsWith('.tmp')
      if (!isBucket && !isTmp) continue
      try {
        unlinkSync(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ bucketDir, name))
        removed.push(`${RATE_LIMIT_DIR}/${name}`)
      } catch (err) {
        if (errnoCode(err) !== 'ENOENT') throw err
      }
    }
    try {
      if (readdirSync(/* turbopackIgnore: true */ bucketDir).length === 0) rmdirSync(/* turbopackIgnore: true */ bucketDir)
    } catch {
      /* 目录非空或不存在：保留/忽略 */
    }
  } catch (err) {
    const code = errnoCode(err)
    if (code !== 'ENOENT' && code !== 'ENOTDIR') throw err
  }
  try {
    if (readdirSync(/* turbopackIgnore: true */ dir).length === 0) rmdirSync(/* turbopackIgnore: true */ dir)
  } catch {
    /* 目录非空或被占用：保留即可 */
  }
  return removed
}
