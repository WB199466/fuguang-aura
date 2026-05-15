'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import WallpaperCard from '@/components/WallpaperCard'
import PromptBlock from '@/components/PromptBlock'
import Lightbox from '@/components/Lightbox'
import wallpapersData from '@/data/wallpapers.json'
import categoriesData from '@/data/categories.json'
import { incrementDownload, getDownloadCount } from '@/lib/download-stats'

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
  coverImage: string
}

const wallpapers = wallpapersData as Wallpaper[]
const categories = categoriesData as Category[]

const categoryGradients: Record<string, string> = {
  'landscape': 'linear-gradient(135deg, #1a472a, #87CEEB)',
  'anime': 'linear-gradient(135deg, #E91E63, #9C27B0)',
  'abstract': 'linear-gradient(135deg, #9C27B0, #FF9800)',
  'people': 'linear-gradient(135deg, #8B0000, #DAA520)',
  'animals': 'linear-gradient(135deg, #1B5E20, #8BC34A)',
  'tech': 'linear-gradient(135deg, #0D1B2A, #00CED1)',
  'minimalist': 'linear-gradient(135deg, #37474F, #B0BEC5)',
  'art': 'linear-gradient(135deg, #BF360C, #FF6D00)',
}

export default function WallpaperDetailPage() {
  const params = useParams()
  const id = params.id as string
  const wallpaper = wallpapers.find((w) => w.id === id)
  const [showPrompt, setShowPrompt] = useState(false)
  const [imgError, setImgError] = useState(false)
  const [downloadStatus, setDownloadStatus] = useState<'idle' | 'downloading' | 'done' | 'error'>('idle')
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)
  const [isFavorited, setIsFavorited] = useState(false)
  const [showCopyTip, setShowCopyTip] = useState(false)
  const [downloadCount, setDownloadCount] = useState(0)

  // 加载下载次数
  useEffect(() => {
    setDownloadCount(getDownloadCount(id))
  }, [id])

  if (!wallpaper) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">🖼️</div>
          <p className="text-fg-text-secondary text-lg">壁纸未找到</p>
          <Link href="/" className="text-fg-gold hover:underline mt-4 inline-block">返回首页</Link>
        </div>
      </div>
    )
  }

  const category = categories.find((c) => c.slug === wallpaper.category)
  const gradient = categoryGradients[wallpaper.category] || categoryGradients['minimalist']
  const icon = category?.icon || '◻️'

  const relatedWallpapers = wallpapers
    .filter((w) => w.category === wallpaper.category && w.id !== wallpaper.id)
    .slice(0, 4)

  // 根据壁纸类型设置显示比例
  const displayAspectRatio = wallpaper.aspectRatio || '16:9'

  const handleDownload = async () => {
    setDownloadStatus('downloading')
    try {
      const response = await fetch(wallpaper.image)
      if (!response.ok) throw new Error('图片未找到')
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `fuguang-${wallpaper.id}.jpg`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      // 下载成功，计数+1
      const newCount = incrementDownload(wallpaper.id)
      setDownloadCount(newCount)
      setDownloadStatus('done')
      setTimeout(() => setDownloadStatus('idle'), 2000)
    } catch {
      setDownloadStatus('error')
      alert('图片尚未上传，敬请期待！')
      setTimeout(() => setDownloadStatus('idle'), 2000)
    }
  }

  // 分享功能 - 复制链接
  const handleShare = async () => {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      setShowCopyTip(true)
      setTimeout(() => setShowCopyTip(false), 2000)
    } catch {
      // Fallback for older browsers
      const textArea = document.createElement('textarea')
      textArea.value = url
      document.body.appendChild(textArea)
      textArea.select()
      document.execCommand('copy')
      document.body.removeChild(textArea)
      setShowCopyTip(true)
      setTimeout(() => setShowCopyTip(false), 2000)
    }
  }

  // 收藏功能
  const handleFavorite = () => {
    setIsFavorited(!isFavorited)
  }

  return (
    <div className="min-h-screen py-12 animate-fade-in">
      {/* Lightbox 组件 */}
      <Lightbox 
        src={wallpaper.image}
        alt=""
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
      />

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
            <li>
              <Link href={`/category/${wallpaper.category}`} className="text-fg-text-secondary hover:text-fg-gold transition-colors">
                {category?.name || wallpaper.category}
              </Link>
            </li>
            <li className="text-fg-text-secondary">/</li>
            <li className="text-fg-text truncate max-w-[200px]">{wallpaper.id}</li>
          </ol>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            {/* Wallpaper Preview - 可点击打开Lightbox */}
            <div 
              className="card-base card-hover overflow-hidden cursor-zoom-in"
              onClick={() => setIsLightboxOpen(true)}
            >
              <div 
                className="relative mx-auto"
                style={{ 
                  aspectRatio: displayAspectRatio,
                  maxHeight: displayAspectRatio === '9:16' ? '85vh' : '70vh'
                }}
              >
                {!imgError ? (
                  <img 
                    src={wallpaper.image}
                    alt=""
                    className="w-full h-full object-cover rounded-xl"
                    onError={() => setImgError(true)}
                  />
                ) : (
                  <div 
                    className="w-full h-full flex items-center justify-center rounded-xl animate-gradient-shift"
                    style={{ background: gradient }}
                  >
                    <div className="text-center">
                      <span className="text-8xl opacity-30 block mb-2">{icon}</span>
                      <p className="text-fg-text/50 text-sm">图片即将上线</p>
                    </div>
                  </div>
                )}
                {/* 点击查看大图提示 */}
                <div className="absolute bottom-4 right-4 bg-black/50 backdrop-blur-sm rounded-full px-3 py-1.5 flex items-center gap-2 text-white/80 text-xs">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                  </svg>
                  点击查看大图
                </div>
              </div>
            </div>

            {/* Category & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Link
                href={`/category/${wallpaper.category}`}
                className="inline-flex items-center space-x-2 px-4 py-2 bg-fg-card border border-fg-border rounded-lg hover:border-fg-gold/50 hover:text-fg-gold transition-colors"
              >
                <span className="text-xl">{icon}</span>
                <span>{category?.name}</span>
              </Link>
              
              <div className="flex items-center gap-3">
                {/* 分享按钮 */}
                <button
                  onClick={handleShare}
                  className="relative inline-flex items-center space-x-2 px-4 py-2 bg-fg-card border border-fg-border rounded-lg hover:border-fg-gold/50 hover:text-fg-gold transition-all"
                >
                  {showCopyTip ? (
                    <>
                      <svg className="w-5 h-5 text-fg-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span className="text-sm">链接已复制</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                      </svg>
                      <span className="text-sm">分享</span>
                    </>
                  )}
                </button>

                {/* 收藏按钮 */}
                <button
                  onClick={handleFavorite}
                  className={`inline-flex items-center space-x-2 px-4 py-2 bg-fg-card border rounded-lg transition-all ${
                    isFavorited 
                      ? 'border-fg-gold/50 text-fg-gold' 
                      : 'border-fg-border hover:border-fg-gold/50 hover:text-fg-gold'
                  }`}
                >
                  <svg 
                    className={`w-5 h-5 transition-transform ${isFavorited ? 'scale-110' : 'group-hover:scale-110'}`}
                    fill={isFavorited ? 'currentColor' : 'none'} 
                    stroke="currentColor" 
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                  <span className="text-sm">{isFavorited ? '已收藏' : '收藏'}</span>
                </button>

                {/* 下载按钮 */}
                <button
                  onClick={handleDownload}
                  disabled={downloadStatus === 'downloading'}
                  className="inline-flex items-center space-x-2 px-6 py-2.5 bg-gradient-to-r from-fg-gold to-yellow-500 text-fg-bg font-semibold rounded-lg hover:shadow-lg hover:shadow-fg-gold/30 transition-all active:scale-95 disabled:opacity-60"
                >
                  {downloadStatus === 'downloading' ? (
                    <>
                      <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      <span>下载中...</span>
                    </>
                  ) : downloadStatus === 'done' ? (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span>下载完成</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      <span>下载壁纸</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Tags */}
            {wallpaper.tags && wallpaper.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-4">
                {wallpaper.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/search?q=${encodeURIComponent(tag)}`}
                    className="px-3 py-1 text-sm bg-fg-card border border-fg-border rounded-full hover:border-fg-gold/50 hover:text-fg-gold transition-colors"
                  >
                    {tag}
                  </Link>
                ))}
                {/* 下载量显示 */}
                {downloadCount > 0 && (
                  <span className="px-3 py-1 text-sm bg-fg-gold/20 border border-fg-gold/30 text-fg-gold rounded-full flex items-center gap-1">
                    📥 {downloadCount}次下载
                  </span>
                )}
              </div>
            )}

            {/* Prompt Section - Collapsible */}
            <div className="card-base overflow-hidden">
              <button
                onClick={() => setShowPrompt(!showPrompt)}
                className="w-full flex items-center justify-between p-4 hover:bg-fg-card-hover transition-colors"
              >
                <h3 className="text-lg font-semibold text-fg-text flex items-center">
                  <svg className="w-5 h-5 mr-2 text-fg-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                  </svg>
                  Prompt 信息
                </h3>
                <svg 
                  className={`w-5 h-5 text-fg-text-secondary transition-transform ${showPrompt ? 'rotate-180' : ''}`}
                  fill="none" stroke="currentColor" viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {showPrompt && wallpaper.prompt && (
                <div className="p-4 pt-0">
                  <PromptBlock
                    positive={wallpaper.prompt.positive}
                    negative={wallpaper.prompt.negative}
                    model={wallpaper.prompt.model}
                    params={wallpaper.prompt.params}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Category Card */}
            <div className="card-base p-6 card-hover">
              <h3 className="text-sm font-medium text-fg-text-secondary mb-4">所属分类</h3>
              <Link
                href={`/category/${wallpaper.category}`}
                className="flex items-center space-x-3 group"
              >
                <span className="text-4xl group-hover:scale-110 transition-transform">{icon}</span>
                <div>
                  <p className="font-semibold text-fg-text group-hover:text-fg-gold transition-colors">
                    {category?.name}
                  </p>
                  <p className="text-sm text-fg-text-secondary">{category?.nameEn}</p>
                </div>
              </Link>
            </div>

            {/* Related Wallpapers */}
            {relatedWallpapers.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-fg-text-secondary mb-4">相关壁纸</h3>
                <div className="grid grid-cols-2 gap-3">
                  {relatedWallpapers.map((wp) => (
                    <WallpaperCard
                      key={wp.id}
                      id={wp.id}
                      image={wp.image}
                      thumbnail={wp.thumbnail}
                      category={wp.category}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
