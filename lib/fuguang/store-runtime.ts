/**
 * 存储运行时：本地验收继续使用 `.data/fuguang` 文件 store；Vercel 线上使用同一座
 * Blob store 里的私有 JSON 状态（按 VERCEL_ENV 分 production / preview 命名空间）。
 *
 * - 未配置 `BLOB_READ_WRITE_TOKEN`：所有调用直接落到本地 store，原有同步语义/测试不变。
 * - 已配置（Vercel 连接 Blob 后自动注入）：把整份动态状态保存在
 *   `fuguang/state/<namespace>.json`，写入用 ETag `ifMatch` 乐观锁 + 冲突重试。
 *   种子作品/分类/颜色/风格仍来自只读 data.ts；这里只持久化访客追加部分。
 *
 * 此模块只由 Node runtime 的 API route 调用（runtimes 已声明 `nodejs`）。
 */
import { BlobPreconditionFailedError, get, put } from '@vercel/blob'
import { createHash, randomUUID } from 'node:crypto'
import * as local from './store'
import {
  MAX_RATE_LIMIT_BUCKETS,
  StoreError,
  SUBMISSION_LIMIT,
  SUBMISSION_WINDOW_MS,
} from './store'
import type { LikeResult, RateLimitResult, SubmissionRecord, WorkDetail, WorksPage } from './store'
import { categoryMap, colorMap, dateNumber, styleMap, works } from './data'
import type { Work } from './types'
import type { SubmissionPayload, WorksQuery } from './validation'

export type StoreBackend = 'blob' | 'local'

export function getStoreBackend(): StoreBackend {
  return process.env.BLOB_READ_WRITE_TOKEN && process.env.BLOB_READ_WRITE_TOKEN.trim() ? 'blob' : 'local'
}

const REMOTE = () => getStoreBackend() === 'blob'

/* -------------------------------------------------------------------------- */
/*                               Remote state shape                            */
/* -------------------------------------------------------------------------- */

interface RemoteState {
  version: 1
  /** 只保存访客追加的喜欢；有效数 = 种子 likes + 数组长度 */
  bySlug: Record<string, string[]>
  downloads: Record<string, number>
  submissions: SubmissionRecord[]
  /** 投稿限流的滑动窗口时间戳，按 IP 哈希分桶（键为 sha256 前 32 hex） */
  submissionRate: Record<string, number[]>
}

type MutationResult<T> = { result: T; commit: boolean }

function freshState(): RemoteState {
  return { version: 1, bySlug: {}, downloads: {}, submissions: [], submissionRate: {} }
}

function asRecord<T>(value: unknown): Record<string, T> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, T>
}

function normaliseState(parsed: unknown): RemoteState {
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new StoreError('STORE_CORRUPT', '云端状态结构不合法，请联系管理员')
  }
  const raw = parsed as Partial<RemoteState>
  return {
    version: 1,
    bySlug: asRecord<string[]>(raw.bySlug),
    downloads: asRecord<number>(raw.downloads),
    submissions: Array.isArray(raw.submissions) ? (raw.submissions as SubmissionRecord[]) : [],
    submissionRate: asRecord<number[]>(raw.submissionRate),
  }
}

function blobPathname(): string {
  // production 与 preview 分开，避免预览部署的验收写入影响正式站；可用 env 显式覆盖。
  const raw = process.env.FUGUANG_STATE_NAMESPACE || process.env.VERCEL_ENV || 'local'
  const namespace = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'local'
  return `fuguang/state/${namespace}.json`
}

async function loadState(): Promise<{ state: RemoteState; etag: string | null }> {
  const found = await get(blobPathname(), { access: 'private', useCache: false })
  if (!found) return { state: freshState(), etag: null }
  if (found.statusCode !== 200) {
    // 我们不传 ifNoneMatch，正常不会走 304；此处按空状态处理并由后续写入补齐。
    return { state: freshState(), etag: found.blob.etag }
  }
  try {
    const text = await new Response(found.stream).text()
    return { state: normaliseState(JSON.parse(text) as unknown), etag: found.blob.etag }
  } catch (error) {
    if (error instanceof StoreError) throw error
    throw new StoreError('STORE_CORRUPT', '云端状态文件无法解析，请联系管理员')
  }
}

async function saveState(state: RemoteState, etag: string | null): Promise<void> {
  await put(blobPathname(), JSON.stringify(state), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
    ...(etag ? { ifMatch: etag } : {}),
  })
}

function isConflict(error: unknown): boolean {
  return (
    error instanceof BlobPreconditionFailedError ||
    (error !== null &&
      typeof error === 'object' &&
      (error as { name?: unknown }).name === 'BlobPreconditionFailedError')
  )
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function mutateState<T>(fn: (state: RemoteState) => MutationResult<T>): Promise<T> {
  const MAX_ATTEMPTS = 8
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const snapshot = await loadState()
    const outcome = fn(snapshot.state)
    if (!outcome.commit) return outcome.result
    try {
      await saveState(snapshot.state, snapshot.etag)
      return outcome.result
    } catch (error) {
      if (isConflict(error) && attempt < MAX_ATTEMPTS - 1) {
        await sleep(30 * (attempt + 1) + Math.floor(Math.random() * 40))
        continue
      }
      throw error
    }
  }
  throw new StoreError('STORE_CONFLICT', '云端状态写入冲突，请重试')
}

/* -------------------------------------------------------------------------- */
/*                              Small pure helpers                            */
/* -------------------------------------------------------------------------- */

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}

function findWorkLocal(slug: string): Work | undefined {
  if (typeof slug !== 'string' || slug.length === 0 || slug.length > 80) return undefined
  return works.find((work) => work.slug === slug)
}

function idsFor(state: RemoteState, slug: string): string[] {
  const value = hasOwn(state.bySlug, slug) ? state.bySlug[slug] : undefined
  if (!Array.isArray(value)) return []
  return value.filter((id): id is string => typeof id === 'string')
}

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return Array.from(new Set(value.filter((id): id is string => typeof id === 'string')))
}

function downloadCountFor(state: RemoteState, slug: string): number {
  const value = hasOwn(state.downloads, slug) ? state.downloads[slug] : 0
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}

/* -------------------------------------------------------------------------- */
/*                                    API                                      */
/* -------------------------------------------------------------------------- */

export async function getMe(visitorId: string): Promise<{ likedSlugs: string[]; counts: Record<string, number> }> {
  if (!REMOTE()) return local.getMe(visitorId)
  const { state } = await loadState()
  const likedSlugs: string[] = []
  const counts: Record<string, number> = {}
  for (const work of works) {
    const ids = cleanIds(idsFor(state, work.slug))
    counts[work.slug] = work.likes + ids.length
    if (ids.includes(visitorId)) likedSlugs.push(work.slug)
  }
  return { likedSlugs, counts }
}

export async function setLike(slug: string, visitorId: string, like: boolean): Promise<LikeResult | undefined> {
  if (!REMOTE()) return local.setLike(slug, visitorId, like)
  const work = findWorkLocal(slug)
  if (!work) return undefined
  return mutateState((state) => {
    const ids = new Set(cleanIds(idsFor(state, slug)))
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
      if (ids.size === 0) delete state.bySlug[slug]
      else state.bySlug[slug] = Array.from(ids)
    }
    return { result: { slug, liked: ids.has(visitorId), likes: work.likes + ids.size }, commit: changed }
  })
}

export async function getDownloads(slug: string): Promise<number> {
  if (!REMOTE()) return local.getDownloads(slug)
  const { state } = await loadState()
  return downloadCountFor(state, slug)
}

export async function recordDownload(slug: string): Promise<number | undefined> {
  if (!REMOTE()) return local.recordDownload(slug)
  const work = findWorkLocal(slug)
  if (!work) return undefined
  return mutateState((state) => {
    const next = downloadCountFor(state, slug) + 1
    state.downloads[slug] = next
    return { result: next, commit: true }
  })
}

export async function getWorkDetail(slug: string): Promise<WorkDetail | undefined> {
  if (!REMOTE()) return local.getWorkDetail(slug)
  const work = findWorkLocal(slug)
  if (!work) return undefined
  const { state } = await loadState()
  const likes = work.likes + cleanIds(idsFor(state, slug)).length
  return { work: { ...work, likes }, likes, downloads: downloadCountFor(state, slug) }
}

function normaliseSearch(value: string): string {
  return value.normalize('NFKC').toLowerCase()
}

export async function listWorks(query: WorksQuery): Promise<WorksPage> {
  if (!REMOTE()) return local.listWorks(query)
  const { state } = await loadState()
  const effectiveLikes = (work: Work): number =>
    work.likes + cleanIds(hasOwn(state.bySlug, work.slug) ? state.bySlug[work.slug] : []).length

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

export async function createSubmission(payload: SubmissionPayload): Promise<SubmissionRecord> {
  if (!REMOTE()) return local.createSubmission(payload)
  const record: SubmissionRecord = {
    id: randomUUID(),
    name: payload.name,
    email: payload.email,
    createdAt: new Date().toISOString(),
  }
  if (payload.link !== undefined) record.link = payload.link
  if (payload.note !== undefined) record.note = payload.note
  return mutateState((state) => {
    state.submissions.push(record)
    return { result: record, commit: true }
  })
}

/** 投稿限流：与本地 store 同语义（同 IP 60 秒内最多 5 次，拒绝的请求不写状态）。 */
export async function consumeSubmissionAttempt(ip: string, now: number = Date.now()): Promise<RateLimitResult> {
  if (!REMOTE()) return local.consumeSubmissionAttempt(ip, now)
  const key = createHash('sha256').update(`fuguang-submission:${ip}`, 'utf8').digest('hex').slice(0, 32)
  const cutoff = now - SUBMISSION_WINDOW_MS
  return mutateState((state) => {
    // 清掉过期的其他桶，再做滑动窗口判定。
    for (const k of Object.keys(state.submissionRate)) {
      const clean = cleanNumbers(state.submissionRate[k]).filter((t) => t > cutoff)
      if (k !== key) {
        if (clean.length === 0) delete state.submissionRate[k]
        else state.submissionRate[k] = clean
      }
    }
    const current = cleanNumbers(state.submissionRate[key])
      .filter((t) => t > cutoff && t <= now)
      .sort((a, b) => a - b)
      .slice(-SUBMISSION_LIMIT)
    if (current.length >= SUBMISSION_LIMIT) {
      const retryAfterSeconds = Math.max(1, Math.ceil((current[0] + SUBMISSION_WINDOW_MS - now) / 1000))
      return { result: { allowed: false, retryAfterSeconds } as RateLimitResult, commit: false }
    }
    current.push(now)
    state.submissionRate[key] = current
    const keys = Object.keys(state.submissionRate)
    if (keys.length > MAX_RATE_LIMIT_BUCKETS) {
      const removable = keys
        .filter((k) => k !== key)
        .sort((a, b) => (cleanNumbers(state.submissionRate[a]).at(-1) ?? 0) - (cleanNumbers(state.submissionRate[b]).at(-1) ?? 0))
      for (const old of removable) {
        if (Object.keys(state.submissionRate).length <= MAX_RATE_LIMIT_BUCKETS) break
        delete state.submissionRate[old]
      }
    }
    return { result: { allowed: true } as RateLimitResult, commit: true }
  })
}

function cleanNumbers(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  return value.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
}
