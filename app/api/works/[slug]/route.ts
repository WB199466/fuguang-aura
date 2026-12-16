import type { NextRequest } from 'next/server'
import { guard, jsonResponse, methodNotAllowed, notFound } from '../../_lib/http'
import { getWorkDetail } from '@/lib/fuguang/store-runtime'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ slug: string }>
}

/**
 * GET /api/works/[slug] → 200 { work（含有效 likes）, likes, downloads }
 * 未知 slug → 404 NOT_FOUND。
 */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  return guard(async () => {
    const { slug } = await params
    const detail = await getWorkDetail(slug)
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
