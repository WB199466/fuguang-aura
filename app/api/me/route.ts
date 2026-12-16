import type { NextRequest } from 'next/server'
import { guard, jsonResponse, methodNotAllowed } from '../_lib/http'
import { attachVisitorCookie, resolveVisitor } from '../_lib/visitor'
import { getMe } from '@/lib/fuguang/store-runtime'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/me
 * → 200 { likedSlugs: string[], counts: Record<slug, number> }（counts 含全部 36 个 slug 的有效喜欢数）
 * 缺失/非法 fg_vid 时签发新访客 ID（HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000；本地 http 不带 Secure）。
 */
export function GET(request: NextRequest) {
  return guard(async () => {
    const visitor = resolveVisitor(request)
    const me = await getMe(visitor.visitorId)
    const response = jsonResponse(me, 200, { Vary: 'Cookie' })
    if (visitor.issued) attachVisitorCookie(response, visitor.visitorId)
    return response
  })
}

export function POST() {
  return methodNotAllowed(['GET'])
}

export function PUT() {
  return methodNotAllowed(['GET'])
}

export function PATCH() {
  return methodNotAllowed(['GET'])
}

export function DELETE() {
  return methodNotAllowed(['GET'])
}
