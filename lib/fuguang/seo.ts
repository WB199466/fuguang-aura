import { site } from './data'
import type { Work } from './types'

/**
 * 浮光宇宙 V2 · SEO 公共常量与 JSON-LD 构造器
 *
 * 统一站点 origin（metadataBase / canonical / sitemap / JSON-LD 都从这里取），
 * 让同一份内容只有一个规范地址，避免线上、本地与预览域名混用。
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://fuguang.art').replace(/\/+$/, '')

export const SITE_NAME = site.meta.name
export const SITE_DESCRIPTION =
  '浮光宇宙是一座中国红为底色的数字壁纸馆：国风幻想、自然风景、城市建筑、动漫插画、人物时尚、极简设计、科技太空、动物生活。手机 9:16 与电脑 16:9 双规格精选壁纸。'

/** 站内相对地址 → 绝对地址（外链原样返回） */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  return `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`
}

/** 我们的日期格式是 yyyy.mm.dd，schema.org 要 yyyy-mm-dd */
export function isoDate(date: string): string {
  return date.replace(/\./g, '-')
}

/** '1080×1920' → { width: 1080, height: 1920 }（解析不了就不给尺寸） */
export function parseResolution(res: string): { width?: number; height?: number } {
  const match = res.match(/^(\d+)\s*[×x]\s*(\d+)$/)
  if (!match) return {}
  return { width: Number(match[1]), height: Number(match[2]) }
}

export const DEFAULT_OG_IMAGE = {
  url: '/v2/og/default.jpg',
  width: 1200,
  height: 630,
  alt: '浮光宇宙 · 每一屏，都值得一眼惊艳',
}

/** 全站 WebSite 结构化数据（放在根布局一次） */
export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: SITE_NAME,
    alternateName: 'FUGUANG UNIVERSE',
    url: `${SITE_URL}/`,
    description: SITE_DESCRIPTION,
    inLanguage: 'zh-CN',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/explore?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  }
}

/** 详情页主实体：壁纸作品 ImageObject（绝对图片地址 + 尺寸 + 作者 + 日期） */
export function wallpaperJsonLd(work: Work) {
  const canonical = absoluteUrl(`/wallpaper/${work.slug}`)
  const dims = parseResolution(work.res)
  return {
    '@context': 'https://schema.org',
    '@type': 'ImageObject',
    '@id': `${canonical}#image`,
    contentUrl: absoluteUrl(work.image),
    thumbnailUrl: absoluteUrl(work.thumb),
    name: work.title,
    description: work.desc,
    caption: work.sub,
    encodingFormat: 'image/webp',
    author: { '@type': 'Person', name: work.author },
    datePublished: isoDate(work.date),
    ...dims,
    keywords: work.tags.join(', '),
    isPartOf: {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
  }
}

/** 详情页面包屑（壁纸馆 → 题材 → 作品） */
export function wallpaperBreadcrumbJsonLd(work: Work, categoryName: string) {
  const canonical = absoluteUrl(`/wallpaper/${work.slug}`)
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '壁纸馆', item: `${SITE_URL}/explore` },
      {
        '@type': 'ListItem',
        position: 2,
        name: categoryName,
        item: `${SITE_URL}/explore?category=${encodeURIComponent(work.category)}`,
      },
      { '@type': 'ListItem', position: 3, name: work.title, item: canonical },
    ],
  }
}
