/**
 * 浮光宇宙 V2 · 浏览器端 API 客户端（/explore 与详情弹层共用）
 *
 * 契约（见 docs/v2-implementation/IMPLEMENTATION-BRIEF.md 第 3 节）：
 * - GET  /api/me                         → { likedSlugs: string[], counts: Record<slug, number> }
 * - POST /api/works/[slug]/like          → { slug, liked, likes }        body: { like: boolean }
 * - GET  /api/works/[slug]               → { work, likes, downloads }
 * - POST /api/works/[slug]/download      → { url, filename, width, height, downloads }
 * - POST /api/submissions                → 201 { ok: true, id }           body: { name, email, link?, note?, website? }
 *
 * 所有失败统一抛 ApiError（带 HTTP 状态、错误码、中文提示与可选 fields）。
 */
import type { Work } from '@/lib/fuguang/types'
import type { ResolutionKey } from '@/lib/fuguang/resolutions'

export interface ApiErrorInit {
  status: number
  code: string
  message: string
  fields?: Record<string, string>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>

  constructor(init: ApiErrorInit) {
    super(init.message)
    this.name = 'ApiError'
    this.status = init.status
    this.code = init.code
    this.fields = init.fields
  }
}

export const NETWORK_ERROR_MESSAGE = '网络似乎开小差了，请稍后再试。'
export const FALLBACK_ERROR_MESSAGE = '服务暂时不可用，请稍后再试。'

interface ErrorEnvelope {
  error?: {
    code?: unknown
    message?: unknown
    fields?: unknown
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
  }
  let response: Response
  try {
    response = await fetch(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...init,
      headers: { ...headers, ...((init?.headers as Record<string, string> | undefined) ?? {}) },
    })
  } catch {
    throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: NETWORK_ERROR_MESSAGE })
  }

  let text = ''
  try {
    text = await response.text()
  } catch {
    text = ''
  }

  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text) as unknown
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const envelope = isRecord(payload) ? (payload as ErrorEnvelope) : null
    const err = envelope?.error
    const message =
      typeof err?.message === 'string' && err.message.trim()
        ? err.message.trim()
        : response.status === 429
          ? '操作太频繁，请稍后再试。'
          : FALLBACK_ERROR_MESSAGE
    let fields: Record<string, string> | undefined
    if (isRecord(err?.fields)) {
      const entries = Object.entries(err.fields).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      )
      if (entries.length > 0) fields = Object.fromEntries(entries)
    }
    throw new ApiError({
      status: response.status,
      code: typeof err?.code === 'string' ? err.code : 'HTTP_ERROR',
      message,
      fields,
    })
  }

  if (!isRecord(payload)) {
    throw new ApiError({ status: response.status, code: 'BAD_RESPONSE', message: FALLBACK_ERROR_MESSAGE })
  }
  return payload as T
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/* -------------------------------------------------------------------------- */
/*                                  GET /api/me                               */
/* -------------------------------------------------------------------------- */

export interface MeResponse {
  likedSlugs: string[]
  counts: Record<string, number>
}

export async function fetchMe(): Promise<MeResponse> {
  const data = await requestJson<Record<string, unknown>>('/api/me', { method: 'GET' })
  if (!Array.isArray(data.likedSlugs) || !isRecord(data.counts)) {
    throw new ApiError({ status: 200, code: 'BAD_RESPONSE', message: FALLBACK_ERROR_MESSAGE })
  }
  const likedSlugs = data.likedSlugs.filter((slug): slug is string => typeof slug === 'string')
  const counts: Record<string, number> = {}
  for (const [slug, value] of Object.entries(data.counts)) {
    const n = asFiniteNumber(value)
    if (n !== undefined) counts[slug] = n
  }
  return { likedSlugs, counts }
}

/* -------------------------------------------------------------------------- */
/*                         POST /api/works/[slug]/like                        */
/* -------------------------------------------------------------------------- */

export interface LikeResponse {
  slug: string
  liked: boolean
  likes: number
}

export async function setWorkLike(slug: string, like: boolean): Promise<LikeResponse> {
  const data = await requestJson<Record<string, unknown>>(
    `/api/works/${encodeURIComponent(slug)}/like`,
    { method: 'POST', body: JSON.stringify({ like }) },
  )
  const likes = asFiniteNumber(data.likes)
  if (typeof data.liked !== 'boolean' || likes === undefined) {
    throw new ApiError({ status: 200, code: 'BAD_RESPONSE', message: FALLBACK_ERROR_MESSAGE })
  }
  return {
    slug: typeof data.slug === 'string' ? data.slug : slug,
    liked: data.liked,
    likes,
  }
}

/* -------------------------------------------------------------------------- */
/*                        GET /api/works/[slug] (detail)                      */
/* -------------------------------------------------------------------------- */

export interface WorkDetailResponse {
  work: Work
  likes: number
  downloads: number
}

export async function fetchWorkDetail(slug: string): Promise<WorkDetailResponse | null> {
  try {
    const data = await requestJson<Record<string, unknown>>(
      `/api/works/${encodeURIComponent(slug)}`,
      { method: 'GET' },
    )
    const likes = asFiniteNumber(data.likes)
    const downloads = asFiniteNumber(data.downloads)
    if (!isRecord(data.work) || likes === undefined) return null
    return {
      work: data.work as unknown as Work,
      likes,
      downloads: downloads ?? 0,
    }
  } catch (error) {
    // 详情增强失败不打断浏览（404/网络抖动都静默回退到种子数据）。
    if (error instanceof ApiError && error.status === 404) return null
    return null
  }
}

/* -------------------------------------------------------------------------- */
/*                       POST /api/works/[slug]/download                      */
/* -------------------------------------------------------------------------- */

export interface DownloadResponse {
  url: string
  filename: string
  width: number
  height: number
  downloads: number
}

export async function requestDownload(slug: string, resolution?: ResolutionKey): Promise<DownloadResponse> {
  const query = resolution ? `?res=${encodeURIComponent(resolution)}` : ''
  const data = await requestJson<Record<string, unknown>>(
    `/api/works/${encodeURIComponent(slug)}/download${query}`,
    { method: 'POST' },
  )
  const downloads = asFiniteNumber(data.downloads)
  if (typeof data.url !== 'string' || !data.url || downloads === undefined) {
    throw new ApiError({ status: 200, code: 'BAD_RESPONSE', message: FALLBACK_ERROR_MESSAGE })
  }
  return {
    url: data.url,
    filename: typeof data.filename === 'string' && data.filename ? data.filename : `${slug}.webp`,
    width: asFiniteNumber(data.width) ?? 0,
    height: asFiniteNumber(data.height) ?? 0,
    downloads,
  }
}

/* -------------------------------------------------------------------------- */
/*                          POST /api/submissions                             */
/* -------------------------------------------------------------------------- */

export interface SubmissionPayload {
  name: string
  email: string
  link?: string
  note?: string
  website?: string
}

export interface SubmissionResponse {
  ok: true
  id: string | null
}

export async function submitWallpaper(payload: SubmissionPayload): Promise<SubmissionResponse> {
  const data = await requestJson<Record<string, unknown>>('/api/submissions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  if (data.ok !== true) {
    throw new ApiError({ status: 201, code: 'BAD_RESPONSE', message: FALLBACK_ERROR_MESSAGE })
  }
  return { ok: true, id: typeof data.id === 'string' ? data.id : null }
}
