import type { Metadata } from 'next'
import './globals.css'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import CustomSidebar from '@/components/CustomSidebar'
import BackToTop from '@/components/BackToTop'

export const metadata: Metadata = {
  title: {
    default: '浮光 - AI壁纸',
    template: '%s | 浮光'
  },
  description: '浮光壁纸站，专注AI生成高质量壁纸。东方美学、赛博东方、星空宇宙、自然意境、极简几何八大主题分类。支持Midjourney、FLUX等AI绘图工具生成精美壁纸。',
  keywords: ['AI壁纸', 'Midjourney壁纸', '高质量壁纸', '古风壁纸', '赛博朋克', '星空壁纸', 'AI生成', '浮光'],
  authors: [{ name: '浮光' }],
  openGraph: {
    title: '浮光 - AI壁纸',
    description: '专注AI生成高质量壁纸的视觉艺术平台',
    type: 'website',
    locale: 'zh_CN',
    siteName: '浮光',
  },
  twitter: {
    card: 'summary_large_image',
    title: '浮光 - AI壁纸',
    description: '专注AI生成高质量壁纸的视觉艺术平台',
  },
  icons: {
    icon: '/favicon.ico',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;600;700;800;900&family=Noto+Sans+SC:wght@300;400;500;600;700&family=ZCOOL+QingKe+HuangYou&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen flex flex-col bg-fg-bg">
        <Header />
        <main className="flex-1 pt-16 page-content-animate">
          {children}
        </main>
        <Footer />
        <CustomSidebar />
        <BackToTop />
      </body>
    </html>
  )
}
