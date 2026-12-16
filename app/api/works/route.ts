import type { NextRequest } from 'next/server'
import { guard, jsonError, jsonResponse, methodNotAllowed } from '../_lib/http'
import { listWorks } from '@/lib/fuguang/store-runtime'
import { parseWorksQuery } from '@/lib/fuguang/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/works?device=&category=&color=&style=&q=&sort=&page=&limit=
 * → 200 { items: Work[]（likes 已合并为有效值）, total, page, limit, hasMore }
 * 参数不合法 → 400 INVALID_QUERY（error.fields 逐字段中文提示）。
 */
export function GET(request: NextRequest) {
  return guard(async () => {
    const parsed = parseWorksQuery(request.nextUrl.searchParams)
    if (!parsed.ok) {
      return jsonError(400, 'INVALID_QUERY', '查询参数不合法，请检查后重试', parsed.fields)
    }
    return jsonResponse(await listWorks(parsed.value))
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
