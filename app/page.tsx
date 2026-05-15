import Link from 'next/link'
import type { Metadata } from 'next'
import WallpaperCard from '@/components/WallpaperCard'
import HeroCarousel from '@/components/HeroCarousel'
import TrendingSection from '@/components/TrendingSection'
import TagCloud from '@/components/TagCloud'
import SiteStats from '@/components/SiteStats'
import RandomWallpaper from '@/components/RandomWallpaper'
import WeeklyPick from '@/components/WeeklyPick'
import MonthlyPick from '@/components/MonthlyPick'
import YearlyPick from '@/components/YearlyPick'
import GuestBook from '@/components/GuestBook'
import AnalogClock from '@/components/AnalogClock'
import MiniCalendar from '@/components/MiniCalendar'
import CustomizeButton from '@/components/CustomizeButton'
import CustomRequestPanel from '@/components/CustomRequestPanel'
import wallpapersData from '@/data/wallpapers.json'
import categoriesData from '@/data/categories.json'
import carouselTopData from '@/data/carousel-top.json'
import carouselBottomData from '@/data/carousel-bottom.json'

export const metadata: Metadata = {
  title: '浮光 - AI生成高质量壁纸',
  description: '浮光壁纸站，专注AI生成高质量壁纸。东方美学、赛博东方、星空宇宙、自然意境、极简几何八大主题分类。支持Midjourney、FLUX等AI绘图工具生成精美壁纸。',
  openGraph: {
    title: '浮光 - AI生成高质量壁纸',
    description: '专注AI生成高质量壁纸的视觉艺术平台',
    images: ['/og-image.jpg'],
  },
}

interface Wallpaper {
  id: string
  image: string
  thumbnail?: string
  category: string
  tags?: string[]
  aspectRatio?: '9:16' | '16:9' | '1:1'
  createdAt: string
}

interface Category {
  slug: string
  name: string
  nameEn: string
  icon: string
  color: string
  coverImage: string
  thumbnail?: string
}

const wallpapers = wallpapersData as Wallpaper[]
const categories = categoriesData as Category[]
const carouselTopItems = carouselTopData
const carouselBottomItems = carouselBottomData

export default function HomePage() {
  // 分类去重（取唯一的slug）
  const uniqueCategories = categories.filter((cat, index, self) =>
    index === self.findIndex(c => c.slug === cat.slug)
  )

  // 获取手机壁纸 (9:16) - 如果不足则补充其他比例
  const mobileRatioWallpapers = wallpapers.filter(w => w.aspectRatio === '9:16')
  const mobileWallpapers = mobileRatioWallpapers.length >= 4 
    ? mobileRatioWallpapers.slice(0, 8)
    : [...mobileRatioWallpapers, ...wallpapers.filter(w => w.aspectRatio !== '9:16').slice(0, 8 - mobileRatioWallpapers.length)].slice(0, 8)

  // 获取桌面壁纸 (16:9) - 如果不足则补充其他比例
  const desktopRatioWallpapers = wallpapers.filter(w => w.aspectRatio === '16:9')
  const desktopWallpapers = desktopRatioWallpapers.length >= 4
    ? desktopRatioWallpapers.slice(0, 12)
    : [...desktopRatioWallpapers, ...wallpapers.filter(w => w.aspectRatio !== '16:9').slice(0, 12 - desktopRatioWallpapers.length)].slice(0, 12)

  return (
    <div className="min-h-screen bg-grid-pattern">
      {/* 左侧悬浮个性定制按钮 */}
      <CustomizeButton />

      {/* 右侧浮动侧边栏 - 固定定位，桌面端显示 */}
      <aside 
        className="fixed right-0 z-40 w-56 hidden lg:block" 
        style={{ top: 'calc(33.33vh + 6rem)', maxHeight: 'calc(100vh - 33.33vh - 10rem)' }}
      >
        {/* 毛玻璃效果背景 */}
        <div className="absolute inset-0 -z-10 sidebar-glass rounded-l-xl" />
        <div className="relative flex flex-col gap-2 p-3 overflow-y-auto scrollbar-hide h-full">
          <AnalogClock />
          <MiniCalendar />
          <TagCloud />
          <SiteStats />
          <RandomWallpaper />
          <CustomRequestPanel />
          <WeeklyPick />
          <MonthlyPick />
          <YearlyPick />
        </div>
      </aside>

      {/* Hero Section - 轮播图作为底层背景，标题叠加在上面 */}
      <section className="relative overflow-hidden" style={{ height: '33.33vh', minHeight: '280px' }}>
        {/* 轮播图底层 - 使用拆分的 top 和 bottom 数据 */}
        <HeroCarousel 
          topItems={carouselTopItems} 
          bottomItems={carouselBottomItems} 
        />

        {/* 标题和副标题叠加层 */}
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-4">
          <h1 className="text-4xl md:text-5xl font-bold text-white drop-shadow-lg mb-2">
            浮光 AURA
          </h1>
          <p className="text-lg text-white/80 drop-shadow-md max-w-2xl">
            AI 生成 · 东方美学 · 视觉艺术
          </p>
        </div>
      </section>

      <main className="container mx-auto px-4 py-8">
        {/* 分类导航 */}
        <section className="mb-12">
          <div className="flex items-center mb-6">
            <h2 className="text-2xl font-bold text-fg-text flex items-center">
              <span className="w-1 h-6 bg-fg-gold mr-3"></span>
              📂 主题分类
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {uniqueCategories.map((category) => (
              <Link
                key={category.slug}
                href={`/category/${category.slug}`}
                className="group"
              >
                <div className="relative h-32 rounded-xl overflow-hidden card-hover">
                  {/* 分类封面 - 使用缩略图 */}
                  <img
                    src={category.thumbnail || category.coverImage}
                    alt={category.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
                  />
                  {/* 渐变遮罩 */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  {/* 分类名称 */}
                  <div className="absolute bottom-3 left-3 right-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{category.icon}</span>
                      <div>
                        <h3 className="text-white font-bold">{category.name}</h3>
                        <p className="text-white/60 text-xs">{category.nameEn}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 手机壁纸区域 */}
        {mobileWallpapers.length > 0 && (
          <section className="mb-12">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-fg-text flex items-center">
                <span className="w-1 h-6 bg-fg-gold mr-3"></span>
                📱 手机壁纸
              </h2>
              <Link href="/category/mobile" className="text-fg-gold hover:text-fg-gold/80 transition-colors">
                查看更多 →
              </Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {mobileWallpapers.map((wallpaper) => (
                <WallpaperCard
                  key={wallpaper.id}
                  id={wallpaper.id}
                  image={wallpaper.image}
                  thumbnail={wallpaper.thumbnail}
                  category={wallpaper.category}
                  aspectRatio={wallpaper.aspectRatio || '9:16'}
                />
              ))}
            </div>
          </section>
        )}

        {/* 热门排行 - 使用缩略图 */}
        <TrendingSection />

        {/* 桌面壁纸区域 */}
        {desktopWallpapers.length > 0 && (
          <section className="mb-12">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-fg-text flex items-center">
                <span className="w-1 h-6 bg-fg-gold mr-3"></span>
                🖥️ 桌面壁纸
              </h2>
              <Link href="/category/desktop" className="text-fg-gold hover:text-fg-gold/80 transition-colors">
                查看更多 →
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {desktopWallpapers.map((wallpaper) => (
                <WallpaperCard
                  key={wallpaper.id}
                  id={wallpaper.id}
                  image={wallpaper.image}
                  thumbnail={wallpaper.thumbnail}
                  category={wallpaper.category}
                  aspectRatio={wallpaper.aspectRatio || '16:9'}
                />
              ))}
            </div>
          </section>
        )}

        {/* 留言区 */}
        <GuestBook />
      </main>

      {/* 页脚 */}
      <footer className="bg-fg-surface py-8 mt-12 border-t border-fg-border/30">
        <div className="container mx-auto px-4 text-center">
          <p className="text-fg-text-secondary text-sm">
            © 2024 浮光 AURA · AI 生成壁纸 · 让光影流动
          </p>
          <p className="text-fg-text-secondary/50 text-xs mt-2">
            Powered by Next.js · fuguang.art
          </p>
        </div>
      </footer>
    </div>
  )
}
