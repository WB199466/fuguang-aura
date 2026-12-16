import { guard, jsonResponse, methodNotAllowed } from '../_lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET /api/health → 200 { ok, service:'fuguang', version:'v0.2', time: ISO } */
export function GET() {
  return guard(() =>
    jsonResponse({
      ok: true,
      service: 'fuguang',
      version: 'v0.2',
      time: new Date().toISOString(),
    }),
  )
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
