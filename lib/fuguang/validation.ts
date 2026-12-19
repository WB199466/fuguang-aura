/**
 * 浮光宇宙 V2 — API 输入校验（纯函数，无 I/O、无框架依赖）
 *
 * 契约见 docs/v2-implementation/IMPLEMENTATION-BRIEF.md 第 3 节。
 * 所有校验失败统一返回 `{ ok: false, fields }`，fields 为「字段名 → 中文提示」。
 */
import {
  CATEGORY_IDS,
  COLOR_IDS,
  DEVICE_IDS,
  STYLE_IDS,
} from './data'
import type { CategoryId, ColorId, DeviceId, SortId, StyleId } from './types'

export const SORT_IDS = ['hot', 'new', 'old'] as const

export const MAX_QUERY_LENGTH = 60
export const DEFAULT_PAGE = 1
export const DEFAULT_LIMIT = 12
export const MIN_LIMIT = 1
// 2026-12-19：馆藏 110 张（R9 68 → R13 110）；上限留出后续上新余量（R9 起 96，R13 起 240）。
export const MAX_LIMIT = 240

export const NAME_MAX_LENGTH = 40
export const EMAIL_MAX_LENGTH = 120
export const LINK_MAX_LENGTH = 300
export const NOTE_MAX_LENGTH = 1000

export type Valid<T> = { ok: true; value: T }
export type Invalid = { ok: false; fields: Record<string, string> }
export type ValidationResult<T> = Valid<T> | Invalid

export interface WorksQuery {
  device?: DeviceId
  category?: CategoryId
  color?: ColorId
  style?: StyleId
  q?: string
  sort: SortId
  page: number
  limit: number
}

/** 以 Unicode 码点计「字数」（中文/emoji 都按 1 个字算）。 */
export function countChars(value: string): number {
  return Array.from(value).length
}

/* -------------------------------------------------------------------------- */
/*                              GET /api/works 查询                            */
/* -------------------------------------------------------------------------- */

/**
 * 读取单值查询参数。
 * - 未出现 → undefined
 * - 出现多次 → 记入 fields 并返回 undefined（拒绝歧义请求，防止参数污染）
 */
function readSingle(
  params: URLSearchParams,
  key: string,
  fields: Record<string, string>,
): string | undefined {
  const all = params.getAll(key)
  if (all.length === 0) return undefined
  if (all.length > 1) {
    fields[key] = `参数 ${key} 只能出现一次`
    return undefined
  }
  return all[0]
}

/** 枚举类参数：trim 后为空字符串视为「未提供」；非空则必须精确命中白名单。 */
function readEnum<T extends string>(
  params: URLSearchParams,
  key: 'device' | 'category' | 'color' | 'style' | 'sort',
  allowed: readonly T[],
  fields: Record<string, string>,
): T | undefined {
  const raw = readSingle(params, key, fields)
  if (raw === undefined) return undefined
  const value = raw.trim()
  if (value === '') return undefined
  if (!(allowed as readonly string[]).includes(value)) {
    fields[key] = `${key} 取值不合法，可选值：${allowed.join(' / ')}`
    return undefined
  }
  return value as T
}

function readInteger(
  params: URLSearchParams,
  key: 'page' | 'limit',
  fields: Record<string, string>,
  options: { min: number; max: number; message: string },
): number | undefined {
  const raw = readSingle(params, key, fields)
  if (raw === undefined) return undefined
  const value = raw.trim()
  if (value === '') return undefined
  if (!/^\d{1,9}$/.test(value)) {
    fields[key] = options.message
    return undefined
  }
  const n = Number(value)
  if (!Number.isSafeInteger(n) || n < options.min || n > options.max) {
    fields[key] = options.message
    return undefined
  }
  return n
}

/**
 * 解析并校验 `/api/works` 的查询参数。
 * 不认识的参数会被忽略（例如用于防缓存的 `_=`）；已知参数一律按白名单校验。
 */
export function parseWorksQuery(searchParams: URLSearchParams): ValidationResult<WorksQuery> {
  const fields: Record<string, string> = {}

  const device = readEnum<DeviceId>(searchParams, 'device', DEVICE_IDS, fields)
  const category = readEnum<CategoryId>(searchParams, 'category', CATEGORY_IDS, fields)
  const color = readEnum<ColorId>(searchParams, 'color', COLOR_IDS, fields)
  const style = readEnum<StyleId>(searchParams, 'style', STYLE_IDS, fields)
  const sort = readEnum<SortId>(searchParams, 'sort', SORT_IDS, fields)

  let q: string | undefined
  const rawQ = readSingle(searchParams, 'q', fields)
  if (rawQ !== undefined) {
    const trimmed = rawQ.trim()
    if (trimmed !== '') {
      if (countChars(trimmed) > MAX_QUERY_LENGTH) {
        fields.q = `搜索词最多 ${MAX_QUERY_LENGTH} 个字`
      } else {
        q = trimmed
      }
    }
  }

  const page = readInteger(searchParams, 'page', fields, {
    min: 1,
    max: 999_999_999,
    message: 'page 必须是不小于 1 的整数',
  })
  const limit = readInteger(searchParams, 'limit', fields, {
    min: MIN_LIMIT,
    max: MAX_LIMIT,
    message: `limit 必须是 ${MIN_LIMIT}–${MAX_LIMIT} 的整数`,
  })

  if (Object.keys(fields).length > 0) return { ok: false, fields }

  const query: WorksQuery = {
    sort: sort ?? 'hot',
    page: page ?? DEFAULT_PAGE,
    limit: limit ?? DEFAULT_LIMIT,
  }
  if (device !== undefined) query.device = device
  if (category !== undefined) query.category = category
  if (color !== undefined) query.color = color
  if (style !== undefined) query.style = style
  if (q !== undefined) query.q = q

  return { ok: true, value: query }
}

/* -------------------------------------------------------------------------- */
/*                        POST /api/works/[slug]/like body                     */
/* -------------------------------------------------------------------------- */

export function validateLikeBody(body: unknown): ValidationResult<{ like: boolean }> {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, fields: { like: '请求体必须是 { "like": boolean } 形式的 JSON 对象' } }
  }
  const like = (body as Record<string, unknown>).like
  if (typeof like !== 'boolean') {
    return { ok: false, fields: { like: 'like 必须是布尔值 true 或 false' } }
  }
  return { ok: true, value: { like } }
}

/* -------------------------------------------------------------------------- */
/*                          POST /api/submissions body                         */
/* -------------------------------------------------------------------------- */

export interface SubmissionPayload {
  name: string
  email: string
  link?: string
  note?: string
}

/** 蜜罐字段 `website` 是否被填写。任何非字符串的显式值（对象/数字/布尔）都按「已填写」处理。 */
export function isHoneypotFilled(body: unknown): boolean {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return false
  const website = (body as Record<string, unknown>).website
  if (website === undefined || website === null) return false
  if (typeof website === 'string') return website.trim().length > 0
  return true
}

/**
 * 常见邮箱格式校验（HTML5 风格：本地部分 + 带点的域名 + 至少一级后缀）。
 * 拒绝空白、控制字符、连续点、首尾点。
 */
const EMAIL_RE =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/

/** 是否为合法的 http/https 链接（只接受 http、https 两种协议）。 */
export function isValidHttpLink(value: string): boolean {
  if (CONTROL_CHARS_RE.test(value)) return false
  if (/\s/.test(value)) return false
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (!url.hostname) return false
  return true
}

/** 校验投稿字段；`website` 蜜罐不在这里处理（由路由先判断并直接返回伪成功）。 */
export function validateSubmission(body: unknown): ValidationResult<SubmissionPayload> {
  if (!isPlainObject(body)) {
    return { ok: false, fields: { form: '请求体必须是 JSON 对象' } }
  }
  const fields: Record<string, string> = {}
  const out: SubmissionPayload = { name: '', email: '' }

  /* name —— 必填，1..40 字 */
  const rawName = body.name
  if (typeof rawName !== 'string') {
    fields.name = '请填写称呼（1–40 字）'
  } else {
    const name = rawName.trim()
    if (name.length === 0) {
      fields.name = '请填写称呼（1–40 字）'
    } else if (CONTROL_CHARS_RE.test(name)) {
      fields.name = '称呼不能包含换行或控制字符'
    } else if (countChars(name) > NAME_MAX_LENGTH) {
      fields.name = `称呼最多 ${NAME_MAX_LENGTH} 个字`
    } else {
      out.name = name
    }
  }

  /* email —— 必填，格式合法且 ≤120 字符 */
  const rawEmail = body.email
  if (typeof rawEmail !== 'string') {
    fields.email = '请填写邮箱地址'
  } else {
    const email = rawEmail.trim()
    if (email.length === 0) {
      fields.email = '请填写邮箱地址'
    } else if (email.length > EMAIL_MAX_LENGTH) {
      fields.email = `邮箱地址最多 ${EMAIL_MAX_LENGTH} 个字符`
    } else if (!EMAIL_RE.test(email)) {
      fields.email = '请输入有效的邮箱地址，例如 name@example.com'
    } else {
      out.email = email
    }
  }

  /* link —— 可选，≤300 且必须是 http/https */
  const rawLink = body.link
  if (rawLink !== undefined && rawLink !== null) {
    if (typeof rawLink !== 'string') {
      fields.link = '链接格式不正确，请输入 http:// 或 https:// 开头的网址'
    } else {
      const link = rawLink.trim()
      if (link.length > 0) {
        if (countChars(link) > LINK_MAX_LENGTH) {
          fields.link = `链接最多 ${LINK_MAX_LENGTH} 个字符`
        } else if (!isValidHttpLink(link)) {
          fields.link = '请输入有效的 http:// 或 https:// 链接'
        } else {
          out.link = link
        }
      }
    }
  }

  /* note —— 可选，≤1000 字 */
  const rawNote = body.note
  if (rawNote !== undefined && rawNote !== null) {
    if (typeof rawNote !== 'string') {
      fields.note = '备注格式不正确'
    } else {
      const note = rawNote.replace(/\r\n/g, '\n').trim()
      if (countChars(note) > NOTE_MAX_LENGTH) {
        fields.note = `备注最多 ${NOTE_MAX_LENGTH} 个字`
      } else if (note.length > 0) {
        out.note = note
      }
    }
  }

  if (Object.keys(fields).length > 0) return { ok: false, fields }
  return { ok: true, value: out }
}

/* -------------------------------------------------------------------------- */
/*                                   其他工具                                  */
/* -------------------------------------------------------------------------- */

/** 解析 `res` 字段（如 "1080×1920"）为数值宽高；兼容 x / X / *。解析失败返回 undefined。 */
export function parseResolution(res: string): { width: number; height: number } | undefined {
  const parts = res.split(/[×xX*]/).map((part) => part.trim())
  if (parts.length !== 2) return undefined
  const width = Number(parts[0])
  const height = Number(parts[1])
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return undefined
  }
  return { width, height }
}
