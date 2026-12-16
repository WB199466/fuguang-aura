import type { NextRequest } from 'next/server'
import { guard, jsonResponse, methodNotAllowed, notFound } from '../../_lib/http'
import { getWorkDetail } from '@/lib/fuguang/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: { slug: string }
}

/**
 * GET /api/works/[slug] → 200 { work（含有效 likes）, likes, downloads }
 * 未知 slug → 404 NOT_FOUND。
 */
export function GET(_request: NextRequest, { params }: RouteContext) {
  return guard(() => {
    const detail = getWorkDetail(params.slug)
    if (!detail) return notFound()
    return jsonResponse(detail)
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
