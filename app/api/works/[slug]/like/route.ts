import type { NextRequest } from 'next/server'
import {
  crossOriginResponse,
  guard,
  jsonContentTypeResponse,
  jsonError,
  jsonResponse,
  LIKE_BODY_MAX_BYTES,
  methodNotAllowed,
  notFound,
  rateLimited,
  readJsonBody,
} from '../../../_lib/http'
import { consumeMemoryRateLimit, LIKE_RATE_LIMIT } from '../../../_lib/rate-limit'
import { attachVisitorCookie, clientIp, resolveVisitor } from '../../../_lib/visitor'
import { findWork } from '@/lib/fuguang/store'
import { setLike } from '@/lib/fuguang/store-runtime'
import { validateLikeBody } from '@/lib/fuguang/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ slug: string }>
}

/**
 * POST /api/works/[slug]/like   body: { "like": true | false }
 * → 200 { slug, liked, likes }
 * - 未知 slug → 404 NOT_FOUND（先于请求体校验）
 * - body 非 JSON / like 非 boolean → 400 INVALID_BODY（error.fields.like）
 * - 按 fg_vid 访客幂等：重复 true / 重复 false 不重复计数、不重复写盘
 * - 首次遇到无 cookie 的访客：签发 fg_vid（HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000；本地 http 不带 Secure）
 * - 安全闸（先于业务逻辑）：有 Origin 且非同源 → 403 FORBIDDEN；Content-Type 不是 application/json
 *   → 415 UNSUPPORTED_MEDIA_TYPE；同 IP 60 秒超过 90 次 → 429 RATE_LIMITED + Retry-After
 */
export async function POST(request: NextRequest, { params }: RouteContext) {
  return guard(async () => {
    const { slug } = await params
    const crossOrigin = crossOriginResponse(request)
    if (crossOrigin) return crossOrigin
    const contentType = jsonContentTypeResponse(request)
    if (contentType) return contentType

    // 同 IP 简单限速（进程内存，滑动窗口）；计入所有通过前置闸门的 POST，包括最终 404/400 的尝试。
    const limit = consumeMemoryRateLimit(`like:${clientIp(request)}`, LIKE_RATE_LIMIT)
    if (!limit.allowed) return rateLimited(limit.retryAfterSeconds, '操作太频繁，请稍后再试')

    if (!findWork(slug)) return notFound()

    const body = await readJsonBody(request, LIKE_BODY_MAX_BYTES)
    if (!body.ok) return body.response

    const validated = validateLikeBody(body.value)
    if (!validated.ok) {
      return jsonError(400, 'INVALID_BODY', '请求体不合法：需要 { "like": true | false }', validated.fields)
    }

    const visitor = resolveVisitor(request)
    const result = await setLike(slug, visitor.visitorId, validated.value.like)
    if (!result) return notFound()

    const response = jsonResponse(result, 200, { Vary: 'Cookie' })
    if (visitor.issued) attachVisitorCookie(response, visitor.visitorId)
    return response
  })
}

export function GET() {
  return methodNotAllowed(['POST'])
}

export function PUT() {
  return methodNotAllowed(['POST'])
}

export function PATCH() {
  return methodNotAllowed(['POST'])
}

export function DELETE() {
  return methodNotAllowed(['POST'])
}
