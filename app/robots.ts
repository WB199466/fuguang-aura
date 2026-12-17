import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/fuguang/seo'

/**
 * /robots.txt — 全站开放抓取，但 API（含喜欢/投稿等写接口）不进索引。
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
