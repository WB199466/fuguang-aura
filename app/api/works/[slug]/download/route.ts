import type { NextRequest } from 'next/server'
import {
  crossOriginResponse,
  guard,
  jsonError,
  jsonOrAbsentContentTypeResponse,
  jsonResponse,
  methodNotAllowed,
  notFound,
  rateLimited,
} from '../../../_lib/http'
import { consumeMemoryRateLimit, DOWNLOAD_RATE_LIMIT } from '../../../_lib/rate-limit'
import { clientIp } from '../../../_lib/visitor'
import { findWork } from '@/lib/fuguang/store'
import { recordDownload } from '@/lib/fuguang/store-runtime'
import { parseResolution } from '@/lib/fuguang/validation'
import { findResolution } from '@/lib/fuguang/resolutions'
import { buildDownloadFilename } from '@/lib/fuguang/client/ui'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ slug: string }>
}

/**
 * POST /api/works/[slug]/download[?res=1080p|2k|4k]   （无请求体）
 * → 200 { url, filename, width, height, downloads }
 *   不带 res 时沿用兼容行为：url = 作品 image，filename = `<slug>.webp`。
 *   带 res 时按设备可选档位返回（手机 1080p/2k；电脑 1080p/2k/4k），
 *   url 为对应清晰度文件、filename = `<slug>-<ratio>-<res>.webp`，
 *   width/height 由所选档位解析，downloads 为自增后的累计数。
 *   非法档位（例如手机请求 4K）→ 400 INVALID_QUERY，不计数。
 * 未知 slug → 404 NOT_FOUND（不计数）。
 * 说明：只做计数，不返回二进制/不代理图片；实际下载由前端用 <a download> 或 fetch Blob 完成。
 *
 * 安全闸（先于业务逻辑）：有 Origin 且非同源 → 403 FORBIDDEN；声明的 Content-Type 既不是
 * application/json 也不是缺省（如跨站表单的 x-www-form-urlencoded / text/plain）→ 415
 * UNSUPPORTED_MEDIA_TYPE；同 IP 60 秒超过 60 次 → 429 RATE_LIMITED + Retry-After。
 * （前端 requestDownload 是无 body 的 fetch POST，不带 Content-Type，必须放行缺省。）
 */
export async function POST(request: NextRequest, { params }: RouteContext) {
  return guard(async () => {
    const { slug } = await params
    const crossOrigin = crossOriginResponse(request)
    if (crossOrigin) return crossOrigin
    const contentType = jsonOrAbsentContentTypeResponse(request)
    if (contentType) return contentType

    const limit = consumeMemoryRateLimit(`download:${clientIp(request)}`, DOWNLOAD_RATE_LIMIT)
    if (!limit.allowed) return rateLimited(limit.retryAfterSeconds, '操作太频繁，请稍后再试')

    const work = findWork(slug)
    if (!work) return notFound()

    const requestedRes = request.nextUrl.searchParams.get('res')
    const target = requestedRes ? findResolution(work, requestedRes) : undefined
    if (requestedRes && !target) {
      return jsonError(400, 'INVALID_QUERY', '该壁纸不支持所选分辨率档位。')
    }

    const downloads = await recordDownload(slug)
    if (downloads === undefined) return notFound()

    const resolution = parseResolution(target?.res ?? work.res)
    return jsonResponse({
      url: target?.url ?? work.image,
      filename: target ? buildDownloadFilename(work.slug, work.ratio, target.key) : `${work.slug}.webp`,
      width: resolution?.width ?? 0,
      height: resolution?.height ?? 0,
      downloads,
    })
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
