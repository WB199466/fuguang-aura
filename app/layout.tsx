import type { Metadata, Viewport } from 'next'
import { JsonLd } from '@/components/fuguang/JsonLd'
import { DEFAULT_OG_IMAGE, SITE_URL, websiteJsonLd } from '@/lib/fuguang/seo'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: '浮光宇宙 · 赛博国风壁纸分享',
    template: '%s · 浮光宇宙',
  },
  description:
    '浮光宇宙是一座中国红为底色的数字壁纸馆：国风幻想、自然风景、城市建筑、动漫插画、人物时尚、极简设计、科技太空、动物生活。手机 9:16 与电脑 16:9 双规格精选壁纸。',
  keywords: ['壁纸', '手机壁纸', '电脑壁纸', '国风壁纸', '赛博国风', '高清壁纸', '浮光宇宙'],
  authors: [{ name: '浮光造物组' }],
  openGraph: {
    title: '浮光宇宙 · 每一屏，都值得一眼惊艳',
    description: '以东方为坐标，向星海借光。八大全品类壁纸，手机与电脑双规格。',
    type: 'website',
    locale: 'zh_CN',
    siteName: '浮光宇宙',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: '浮光宇宙 · 赛博国风壁纸分享',
    description: '八大全品类壁纸，手机 9:16 与电脑 16:9 双规格。',
    images: [DEFAULT_OG_IMAGE],
  },
  icons: { icon: '/favicon.ico' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#050305',
  colorScheme: 'dark',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="preload" href="/v2/fonts/NotoSerifSC-VF.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/v2/fonts/NotoSansSC-VF.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        {children}
        <JsonLd data={websiteJsonLd()} />
      </body>
    </html>
  )
}
