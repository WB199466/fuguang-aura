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

        {/* 标题叠加层 - 保持V1.11原始样式 */}
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center">
          <h1 
            className="hero-title"
          >
            浮光
          </h1>
          <p className="text-lg md:text-xl text-fg-text/60 mt-3 tracking-[0.3em]">
            AI生成 · 高质量壁纸
          </p>
        </div>
      </section>

      {/* 分类导航 - 大封面卡片横铺满，V1.11原始布局 */}
      <section className="py-8 lg:pr-60">
        <div className="max-w-7xl mx-auto px-4">
          {/* 8个分类一行，平铺满整行 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-3">
            {uniqueCategories.map((category) => (
              <Link
                key={category.slug}
                href={`/category/${category.slug}`}
                className="group relative overflow-hidden rounded-xl aspect-[16/9] cursor-pointer"
              >
                {/* 背景图 - 使用缩略图优化加载 */}
                <div 
                  className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-110"
                  style={{ 
                    backgroundImage: `url(${category.thumbnail || category.coverImage})`,
                    backgroundColor: category.color,
                  }}
                />
                {/* 暗色遮罩 - hover时变浅 */}
                <div 
                  className="absolute inset-0 bg-black/60 group-hover:bg-black/30 transition-all duration-300"
                  style={{ backgroundColor: `color-mix(in srgb, ${category.color} 30%, rgb(0,0,0))` }}
                />
                {/* 分类名称和英文名 */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-2 z-10">
                  <span className="text-xl mb-1">{category.icon}</span>
                  <span className="text-sm font-bold text-white drop-shadow-lg">{category.name}</span>
                  <span className="text-xs text-white/70 mt-0.5">{category.nameEn}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 全宽内容区 - 右侧留出侧边栏空间 */}
      <div className="max-w-7xl mx-auto px-4 lg:pr-60">
        {/* 热门排行区 */}
        <TrendingSection />

        {/* 手机壁纸专区 */}
        <section className="py-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-fg-text flex items-center">
              <span className="w-1 h-6 bg-fg-gold mr-3"></span>
              📱 手机壁纸
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {mobileWallpapers.map((wallpaper) => (
              <WallpaperCard
                key={wallpaper.id}
                id={wallpaper.id}
                image={wallpaper.image}
                thumbnail={wallpaper.thumbnail}
                category={wallpaper.category}
                tags={wallpaper.tags}
                aspectRatio="9:16"
              />
            ))}
          </div>
        </section>

        {/* 桌面壁纸专区 - 16:9横版显示，V1.11原始布局 */}
        <section className="py-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-fg-text flex items-center">
              <span className="w-1 h-6 bg-fg-gold mr-3"></span>
              🖥️ 桌面壁纸
            </h2>
            <Link 
              href="/search"
              className="text-fg-gold hover:text-fg-text transition-colors text-sm flex items-center group"
            >
              查看全部
              <svg className="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {desktopWallpapers.map((wallpaper) => (
              <WallpaperCard
                key={wallpaper.id}
                id={wallpaper.id}
                image={wallpaper.image}
                thumbnail={wallpaper.thumbnail}
                category={wallpaper.category}
                tags={wallpaper.tags}
                aspectRatio="16:9"
              />
            ))}
          </div>
        </section>

        {/* 友友留言专区 */}
        <GuestBook />
      </div>

      {/* Footer - 保持V1.11原始内容 */}
      <footer className="bg-fg-surface py-8 mt-12 border-t border-fg-border/30">
        <div className="container mx-auto px-4 text-center">
          <p className="text-fg-text-secondary text-sm">
            © 2024 浮光 · AI生成壁纸 · 让光影流动
          </p>
          <p className="text-fg-text-secondary/50 text-xs mt-2">
            Powered by Next.js
          </p>
        </div>
      </footer>
    </div>
  )
}
