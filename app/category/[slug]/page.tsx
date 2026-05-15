import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import WallpaperCard from '@/components/WallpaperCard'
import wallpapersData from '@/data/wallpapers.json'
import categoriesData from '@/data/categories.json'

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
  description: string
  icon: string
  color: string
  coverImage: string
  thumbnail?: string
}

const wallpapers = wallpapersData as Wallpaper[]
const categories = categoriesData as Category[]

export async function generateStaticParams() {
  return categories.map((category) => ({
    slug: category.slug,
  }))
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const category = categories.find((c) => c.slug === slug)
  
  if (!category) {
    return {
      title: '分类未找到 | 浮光',
    }
  }

  return {
    title: `${category.name}壁纸 - 浮光`,
    description: `${category.name}壁纸合集，${category.description}。浮光壁纸站提供AI生成高质量${category.name}壁纸下载。`,
    openGraph: {
      title: `${category.name}壁纸 - 浮光`,
      description: `${category.name}壁纸合集，${category.description}`,
    },
  }
}

export default async function CategoryPage({ params }: PageProps) {
  const { slug } = await params
  const category = categories.find((c) => c.slug === slug)
  
  if (!category) {
    notFound()
  }

  const categoryWallpapers = wallpapers.filter((w) => w.category === slug)

  return (
    <div className="min-h-screen py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="mb-8">
          <ol className="flex items-center space-x-2 text-sm flex-wrap">
            <li>
              <Link href="/" className="text-fg-text-secondary hover:text-fg-gold transition-colors">
                首页
              </Link>
            </li>
            <li className="text-fg-text-secondary">/</li>
            <li className="text-fg-gold">{category.name}</li>
          </ol>
        </nav>

        {/* Category Header - 带封面图 */}
        <div 
          className="relative mb-12 animate-fade-in overflow-hidden rounded-b-2xl"
          style={{ 
            height: '200px',
            background: `linear-gradient(135deg, ${category.color}40, ${category.color}20)`,
          }}
        >
          {/* 封面背景图（使用缩略图，带暗色遮罩） */}
          <div 
            className="absolute inset-0 bg-cover bg-center"
            style={{ 
              backgroundImage: `url(${category.thumbnail || category.coverImage})`,
            }}
          >
            <div className="absolute inset-0 bg-black/50" />
          </div>
          
          {/* 分类信息 */}
          <div className="relative h-full flex flex-col items-center justify-center text-center px-4">
            <span className="text-6xl mb-3">{category.icon}</span>
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
              {category.name}
            </h1>
            <p className="text-white/70 text-sm mb-2">{category.nameEn}</p>
            <p className="text-white/50 text-xs">{category.description}</p>
          </div>
        </div>

        {/* Wallpapers Grid */}
        {categoryWallpapers.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {categoryWallpapers.map((wallpaper) => (
              <WallpaperCard
                key={wallpaper.id}
                id={wallpaper.id}
                image={wallpaper.image}
                thumbnail={wallpaper.thumbnail}
                category={wallpaper.category}
                tags={wallpaper.tags}
                aspectRatio={wallpaper.aspectRatio}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">{category.icon}</div>
            <p className="text-fg-text-secondary text-lg">
              暂无 {category.name} 分类的壁纸
            </p>
            <p className="text-fg-text-secondary/70 text-sm mt-2">
              敬请期待更多内容
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
