'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import WallpaperCard from '@/components/WallpaperCard'
import wallpapersData from '@/data/wallpapers.json'
import categoriesData from '@/data/categories.json'
import { getAllTags } from '@/lib/data'

interface Wallpaper {
  id: string
  image: string
  thumbnail?: string
  category: string
  tags?: string[]
  aspectRatio?: '9:16' | '16:9' | '1:1'
  prompt?: {
    positive: string
    negative: string
    model: string
    params: string
  }
  createdAt: string
}

interface Category {
  slug: string
  name: string
  nameEn: string
  icon: string
  color: string
}

const wallpapers = wallpapersData as Wallpaper[]
const categories = categoriesData as Category[]

function SearchContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const initialQuery = searchParams.get('q') || ''
  const allTags = getAllTags()
  const topTags = allTags.slice(0, 12).map(t => t.tag)
  
  const [query, setQuery] = useState(initialQuery)
  const [results, setResults] = useState<Wallpaper[]>([])
  
  // 即时搜索函数（带debounce）
  const performSearch = useCallback((searchQuery: string) => {
    if (searchQuery.trim()) {
      const searchLower = searchQuery.toLowerCase()
      const searchResults = wallpapers.filter((wallpaper) => {
        return (
          wallpaper.category.toLowerCase().includes(searchLower) ||
          wallpaper.prompt?.positive.toLowerCase().includes(searchLower) ||
          wallpaper.tags?.some(tag => tag.toLowerCase().includes(searchLower))
        )
      })
      setResults(searchResults)
      // 更新URL参数
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`, { scroll: false })
    } else {
      setResults([])
      router.push('/search', { scroll: false })
    }
  }, [router])

  // Debounce 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      performSearch(query)
    }, 300)
    
    return () => clearTimeout(timer)
  }, [query, performSearch])

  // 初始化时搜索
  useEffect(() => {
    if (initialQuery) {
      performSearch(initialQuery)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleTagClick = (tag: string) => {
    setQuery(tag)
  }

  // 清除搜索
  const handleClear = () => {
    setQuery('')
  }

  // 分类快捷筛选
  const handleCategoryClick = (slug: string) => {
    setQuery(slug)
  }

  return (
    <div className="min-h-screen py-12 bg-grid-pattern">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Search Header */}
        <div className="mb-12 animate-fade-in">
          <h1 className="text-3xl font-bold text-fg-text mb-6 text-center">
            搜索壁纸
          </h1>
          
          {/* 搜索框 */}
          <div className="max-w-2xl mx-auto">
            <div className="relative">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索分类、标签或描述..."
                className="w-full px-6 py-4 pr-14 bg-fg-card border border-fg-border rounded-full text-fg-text placeholder-fg-text-secondary focus:outline-none focus:border-fg-gold transition-all text-lg"
              />
              {/* 清除按钮 */}
              {query && (
                <button
                  onClick={handleClear}
                  className="absolute right-16 top-1/2 -translate-y-1/2 p-2 text-fg-text-secondary hover:text-fg-gold transition-colors"
                  aria-label="清除搜索"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
              <button
                className="absolute right-2 top-1/2 -translate-y-1/2 p-3 bg-fg-gold text-fg-bg rounded-full hover:bg-opacity-90 transition-all btn-hover"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </button>
            </div>
          </div>

          {/* 分类快捷筛选 */}
          {!query && (
            <div className="mt-8">
              <h3 className="text-lg font-semibold text-fg-text mb-4 text-center flex items-center justify-center">
                <span className="mr-2">📂</span>
                分类筛选
              </h3>
              <div className="flex flex-wrap justify-center gap-3">
                {categories.map((cat) => (
                  <button
                    key={cat.slug}
                    onClick={() => handleCategoryClick(cat.slug)}
                    className="flex items-center gap-2 px-4 py-2 rounded-full transition-all hover:scale-105"
                    style={{ 
                      backgroundColor: `${cat.color}20`,
                      border: `1px solid ${cat.color}40`,
                    }}
                  >
                    <span className="text-lg">{cat.icon}</span>
                    <span className="text-sm text-fg-text">{cat.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 热门标签 */}
          {!query && (
            <div className="mt-8">
              <h3 className="text-lg font-semibold text-fg-text mb-4 text-center flex items-center justify-center">
                <span className="mr-2">🏷️</span>
                热门标签
              </h3>
              <div className="flex flex-wrap justify-center gap-2">
                {topTags.map((tag, index) => (
                  <button
                    key={tag}
                    onClick={() => handleTagClick(tag)}
                    className={`tag-item ${index < 3 ? 'tag-hot' : ''}`}
                    style={{
                      fontSize: index < 3 ? '0.95rem' : index < 7 ? '0.875rem' : '0.8rem'
                    }}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {query && (
            <p className="text-center text-fg-text-secondary mt-4">
              找到 <span className="text-fg-gold font-semibold">{results.length}</span> 个与 "{query}" 相关的壁纸
            </p>
          )}
        </div>

        {/* Search Results */}
        {query ? (
          results.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {results.map((wallpaper) => (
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
              <div className="text-6xl mb-4">🔍</div>
              <p className="text-fg-text-secondary text-lg mb-2">
                未找到与 "{query}" 相关的壁纸
              </p>
              <p className="text-fg-text-secondary/70 text-sm mb-6">
                试试其他关键词
              </p>
              {/* 推荐热门标签 */}
              <div className="flex flex-wrap justify-center gap-2">
                <span className="text-sm text-fg-text-secondary mr-2">热门：</span>
                {topTags.slice(0, 5).map((tag) => (
                  <button
                    key={tag}
                    onClick={() => handleTagClick(tag)}
                    className="tag-item"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )
        ) : (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">✨</div>
            <p className="text-fg-text-secondary text-lg mb-2">
              点击上方分类或标签开始搜索
            </p>
            <p className="text-fg-text-secondary/70 text-sm">
              或输入关键词搜索分类、描述
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

// Loading fallback for Suspense
function SearchLoading() {
  return (
    <div className="min-h-screen py-12 bg-grid-pattern">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-12 animate-fade-in">
          <h1 className="text-3xl font-bold text-fg-text mb-6 text-center">
            搜索壁纸
          </h1>
          <div className="max-w-2xl mx-auto">
            <div className="h-14 bg-fg-card rounded-full animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchLoading />}>
      <SearchContent />
    </Suspense>
  )
}
