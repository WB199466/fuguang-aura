/**
 * 浮光宇宙 V2 — API 路由共用 HTTP 小工具（非路由文件；`_lib` 目录不参与 Next 路由）。
 *
 * 统一响应约定：
 *   成功：JSON 对象
 *   失败：{ "error": { "code": "...", "message": "中文提示", "fields"?: { "字段": "中文提示" } } }
 * 所有 API 响应都带 `Cache-Control: no-store`（计数/访客状态不可缓存）。
 */
import { NextResponse } from 'next/server'

export type ApiErrorCode =
  | 'INVALID_QUERY'
  | 'INVALID_BODY'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'PAYLOAD_TOO_LARGE'
  | 'METHOD_NOT_ALLOWED'
  | 'INTERNAL_ERROR'

export interface ApiErrorPayload {
  error: {
    code: ApiErrorCode
    message: string
    fields?: Record<string, string>
  }
}

const BASE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Content-Type-Options': 'nosniff',
}

/** 成功/普通 JSON 响应。`extraHeaders` 会覆盖默认头（例如 Vary、Retry-After）。 */
export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { ...BASE_HEADERS, ...(extraHeaders ?? {}) },
  })
}

/** 规范错误响应：`{ error: { code, message, fields? } }`。 */
export function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
  fields?: Record<string, string>,
  extraHeaders?: Record<string, string>,
): NextResponse {
  const error: ApiErrorPayload['error'] = { code, message }
  if (fields && Object.keys(fields).length > 0) error.fields = fields
  return jsonResponse({ error } satisfies ApiErrorPayload, status, extraHeaders)
}

export function notFound(message = '未找到该作品'): NextResponse {
  return jsonError(404, 'NOT_FOUND', message)
}

export function methodNotAllowed(allow: string[]): NextResponse {
  return jsonError(405, 'METHOD_NOT_ALLOWED', '不支持的请求方法', undefined, {
    Allow: allow.join(', '),
  })
}

export function rateLimited(retryAfterSeconds: number, message = '投稿太频繁，请稍后再试'): NextResponse {
  return jsonError(429, 'RATE_LIMITED', message, undefined, {
    'Retry-After': String(retryAfterSeconds),
  })
}

export function payloadTooLarge(): NextResponse {
  return jsonError(413, 'PAYLOAD_TOO_LARGE', '请求内容过大')
}

export function forbidden(message = '请求来源不被允许'): NextResponse {
  return jsonError(403, 'FORBIDDEN', message)
}

export function unsupportedMediaType(message = 'Content-Type 必须为 application/json'): NextResponse {
  return jsonError(415, 'UNSUPPORTED_MEDIA_TYPE', message)
}

export function internalError(): NextResponse {
  return jsonError(500, 'INTERNAL_ERROR', '服务暂时不可用，请稍后再试')
}

/**
 * 统一兜底：任何未预期异常都记录到服务端日志（仅错误对象，不含请求体/邮箱等个人信息），
 * 对外只返回通用 JSON 500，绝不泄露堆栈或文件路径。
 */
export async function guard(
  handler: () => Response | NextResponse | Promise<Response | NextResponse>,
): Promise<Response> {
  try {
    return await handler()
  } catch (err) {
    console.error('[fuguang/api] unexpected error:', err)
    return internalError()
  }
}

export type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; kind: 'invalid' | 'too_large'; response: NextResponse }

/** 请求体上限（字节）：like 4KiB，submissions 16KiB。 */
export const LIKE_BODY_MAX_BYTES = 4 * 1024
export const SUBMISSION_BODY_MAX_BYTES = 16 * 1024

function firstHeaderValue(value: string | null): string | null {
  if (typeof value !== 'string') return null
  const first = value.split(',')[0]?.trim()
  return first ? first : null
}

function mediaType(value: string | null): string {
  if (typeof value !== 'string') return ''
  return (value.split(';')[0] ?? '').trim().toLowerCase()
}

/**
 * 同源校验（POST 的 CSRF 纵深防御；SameSite=Lax 之外再加一层）：
 * - 无 Origin 头 → 放行（curl / 非浏览器客户端 / 测试脚本）
 * - 有 Origin → 必须与本次请求的协议 + Host 一致，否则 403 FORBIDDEN
 * - `Origin: null`（沙箱 iframe / file:// 等）→ 403
 * 反向代理部署时以 X-Forwarded-Host / X-Forwarded-Proto（可信代理写入）为准，缺省回退 Host。
 */
export function crossOriginResponse(request: Request): NextResponse | null {
  const originHeader = request.headers.get('origin')
  if (originHeader === null) return null
  const trimmed = originHeader.trim()
  if (trimmed === '' || trimmed.toLowerCase() === 'null') return forbidden()

  let actual: string
  try {
    actual = new URL(trimmed).origin
  } catch {
    return forbidden()
  }

  const host =
    firstHeaderValue(request.headers.get('x-forwarded-host')) ??
    firstHeaderValue(request.headers.get('host'))
  if (!host) return forbidden()
  const proto = (firstHeaderValue(request.headers.get('x-forwarded-proto')) ?? 'http').toLowerCase()
  if (proto !== 'http' && proto !== 'https') return forbidden()

  let expected: string
  try {
    expected = new URL(`${proto}://${host}`).origin
  } catch {
    return forbidden()
  }
  return actual === expected ? null : forbidden()
}

/**
 * 带 JSON 请求体的 POST（like / submissions）必须声明 `Content-Type: application/json`
 * （允许 `; charset=utf-8` 等参数）。否则 415 UNSUPPORTED_MEDIA_TYPE —— 跨站表单
 * （application/x-www-form-urlencoded / multipart/form-data / text/plain）在浏览器里无需预检即可发出，
 * 这一层把它们挡在解析之前。
 */
export function jsonContentTypeResponse(request: Request): NextResponse | null {
  if (mediaType(request.headers.get('content-type')) === 'application/json') return null
  return unsupportedMediaType()
}

/**
 * 无请求体的 POST（download）：允许缺少 Content-Type（前端 fetch POST 不带 body 时即如此，curl 亦然），
 * 但如果明确声明了其他类型（尤其是跨站表单的 x-www-form-urlencoded / multipart / text/plain）→ 415。
 */
export function jsonOrAbsentContentTypeResponse(request: Request): NextResponse | null {
  const raw = request.headers.get('content-type')
  if (raw === null || raw.trim() === '') return null
  return mediaType(raw) === 'application/json' ? null : unsupportedMediaType()
}

/**
 * 读取并解析 JSON 请求体（带大小上限）。
 * - 无 body / 空 body / 非法 JSON → { ok:false, kind:'invalid' }，调用方转 400 INVALID_BODY
 * - 超过上限 → 413 PAYLOAD_TOO_LARGE
 *
 * 安全要点（security review）：不能先 `await request.text()` 再比较长度 —— 那样 chunked
 * 传输（没有 Content-Length）会先把整个大包读进内存。这里改为**流式**读取 `request.body`：
 * 累计字节数一旦超过上限立即 `reader.cancel()` 停止读取并返回 413，内存占用以 maxBytes 为界。
 * Content-Length 仅在声明值超过上限时用于快速拒绝（不能作为可信依据，仍以实际读取字节为准）。
 */
export async function readJsonBody(request: Request, maxBytes: number): Promise<JsonBodyResult> {
  const declared = request.headers.get('content-length')
  if (declared !== null) {
    const declaredBytes = Number(declared)
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      // 不读取超大 body；直接拒绝
      return { ok: false, kind: 'too_large', response: payloadTooLarge() }
    }
  }

  const stream = request.body
  if (!stream) {
    return {
      ok: false,
      kind: 'invalid',
      response: jsonError(400, 'INVALID_BODY', '请求体不能为空，请发送 JSON 对象'),
    }
  }

  const reader = stream.getReader()
  const chunks: Buffer[] = []
  let total = 0
  let tooLarge = false
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue
      total += value.byteLength
      if (total > maxBytes) {
        tooLarge = true
        // 超限即停：取消剩余流，不把 chunked 大包整个缓冲进内存。
        try {
          await reader.cancel()
        } catch {
          /* 对端可能已断开：忽略 */
        }
        break
      }
      chunks.push(Buffer.from(value))
    }
  } catch {
    try {
      await reader.cancel()
    } catch {
      /* ignore */
    }
    return {
      ok: false,
      kind: 'invalid',
      response: jsonError(400, 'INVALID_BODY', '请求体读取失败，请发送合法的 JSON'),
    }
  } finally {
    try {
      reader.releaseLock()
    } catch {
      /* ignore */
    }
  }

  if (tooLarge) {
    return { ok: false, kind: 'too_large', response: payloadTooLarge() }
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') {
    return {
      ok: false,
      kind: 'invalid',
      response: jsonError(400, 'INVALID_BODY', '请求体不能为空，请发送 JSON 对象'),
    }
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch {
    return {
      ok: false,
      kind: 'invalid',
      response: jsonError(400, 'INVALID_BODY', '请求体不是合法的 JSON'),
    }
  }
}
