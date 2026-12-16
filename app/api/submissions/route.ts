import type { NextRequest } from 'next/server'
import {
  crossOriginResponse,
  guard,
  jsonContentTypeResponse,
  jsonError,
  jsonResponse,
  methodNotAllowed,
  rateLimited,
  readJsonBody,
  SUBMISSION_BODY_MAX_BYTES,
} from '../_lib/http'
import { clientIp } from '../_lib/visitor'
import { consumeSubmissionAttempt, createSubmission } from '@/lib/fuguang/store-runtime'
import { isHoneypotFilled, validateSubmission } from '@/lib/fuguang/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/submissions  body: { name, email, link?, note?, website? }
 *
 * 成功 → 201 { ok: true, id: <uuid> }
 * 蜜罐 website 非空 → 201 { ok: true, id: 'discarded' }（不落盘、不计限流；对机器人表现为成功）
 * 字段不合法 → 400 VALIDATION_ERROR，error.fields 为逐字段中文提示
 * 同 IP 60 秒内超过 5 次尝试 → 429 RATE_LIMITED + Retry-After（秒）
 * 请求体过大 → 413 PAYLOAD_TOO_LARGE；非法 JSON → 400 INVALID_BODY
 * 安全闸（先于读取请求体/限流记账）：有 Origin 且非同源 → 403 FORBIDDEN；
 * Content-Type 不是 application/json → 415 UNSUPPORTED_MEDIA_TYPE。
 *
 * 限流口径：每一次「非蜜罐」尝试都占用一次配额，包括字段校验失败、空/非法 JSON、超大 body；
 * 被限流的请求不再记账（不会延长封禁）。蜜罐请求不计数。
 * （Content-Type / Origin 不合法属于传输层闸门：直接 403/415，不读取 body、不占配额。）
 *
 * 隐私：本接口是只写接口 —— 没有任何读取/列表 API，成功响应不包含邮箱、备注等投稿内容，
 * 服务端日志也不记录请求体。投稿原样保存于 .data/fuguang/submissions.json（本地文件，已 gitignore）。
 */
export async function POST(request: NextRequest) {
  return guard(async () => {
    const crossOrigin = crossOriginResponse(request)
    if (crossOrigin) return crossOrigin
    const contentType = jsonContentTypeResponse(request)
    if (contentType) return contentType

    const ip = clientIp(request)
    const body = await readJsonBody(request, SUBMISSION_BODY_MAX_BYTES)

    if (!body.ok) {
      // 无法解析的请求体同样可能是机器人刷接口：占一次配额后再返回原错误。
      const limit = await consumeSubmissionAttempt(ip)
      if (!limit.allowed) return rateLimited(limit.retryAfterSeconds)
      return body.response
    }

    // 蜜罐：不校验、不落盘、不计限流、不泄露任何线索 —— 直接伪成功。
    if (isHoneypotFilled(body.value)) {
      return jsonResponse({ ok: true, id: 'discarded' }, 201)
    }

    const limit = await consumeSubmissionAttempt(ip)
    if (!limit.allowed) return rateLimited(limit.retryAfterSeconds)

    const validated = validateSubmission(body.value)
    if (!validated.ok) {
      return jsonError(400, 'VALIDATION_ERROR', '请检查填写内容后重试', validated.fields)
    }

    const record = await createSubmission(validated.value)
    return jsonResponse({ ok: true, id: record.id }, 201)
  })
}

/** 投稿列表永远不通过 API 暴露（只写）。 */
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
