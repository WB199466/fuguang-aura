import type { MetadataRoute } from 'next'
import { site, works } from '@/lib/fuguang/data'
import { SITE_URL, isoDate } from '@/lib/fuguang/seo'

/**
 * /sitemap.xml — 星门入口 + 壁纸馆 + 36 张壁纸详情页。
 *
 * 只收可被收录的规范地址：/explore 的筛选参数一律 canonical 到 /explore，
 * 所以不把 `?category=` 这类查询串塞进 sitemap；/api/ 与 404 也不收。
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const siteUpdated = new Date(isoDate(site.meta.updated))
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: siteUpdated,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${SITE_URL}/explore`,
      lastModified: siteUpdated,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    ...works.map((work) => ({
      url: `${SITE_URL}/wallpaper/${work.slug}`,
      lastModified: new Date(isoDate(work.date)),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ]
}
