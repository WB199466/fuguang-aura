'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { incrementDownload, getDownloadCount } from '@/lib/download-stats'

interface WallpaperCardProps {
  id: string
  image: string
  category: string
  tags?: string[]
  aspectRatio?: '9:16' | '16:9' | '1:1'
}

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

const categoryIcons: Record<string, string> = {
  'landscape': '🏔️',
  'anime': '🎭',
  'abstract': '🎨',
  'people': '👤',
  'animals': '🐉',
  'tech': '🤖',
  'minimalist': '◻️',
  'art': '🖼️',
}

export default function WallpaperCard({ id, image, category, tags, aspectRatio = '16:9' }: WallpaperCardProps) {
  const gradient = categoryGradients[category] || categoryGradients['minimalist']
  const icon = categoryIcons[category] || '◻️'
  const [imgError, setImgError] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)
  const [downloadCount, setDownloadCount] = useState(0)

  // 加载下载次数
  useEffect(() => {
    setDownloadCount(getDownloadCount(id))
  }, [id])

  // 将 aspectRatio 从 "9:16" 格式转换为 CSS 可识别的 "9/16" 格式
  const cssAspectRatio = aspectRatio.replace(':', '/')

  // 快捷下载功能
  const handleQuickDownload = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    
    if (isDownloading) return
    setIsDownloading(true)
    
    try {
      const response = await fetch(image)
      if (!response.ok) throw new Error('图片未找到')
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `fuguang-${id}.jpg`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      // 下载成功，计数+1
      const newCount = incrementDownload(id)
      setDownloadCount(newCount)
    } catch {
      alert('图片尚未上传，敬请期待！')
    } finally {
      setTimeout(() => setIsDownloading(false), 1000)
    }
  }

  return (
    <Link href={`/wallpaper/${id}`} className="block group">
      <div className="card-base card-hover overflow-hidden">
        {/* Image - 根据aspectRatio设置比例 */}
        <div 
          className="relative overflow-hidden placeholder-shift"
          style={{ aspectRatio: cssAspectRatio }}
        >
          {!imgError ? (
            <img 
              src={image}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover transition-opacity duration-500 opacity-0"
              onLoad={(e) => {
                setImgError(false)
                e.currentTarget.classList.remove('opacity-0')
              }}
              onError={() => setImgError(true)}
            />
          ) : (
            <div 
              className="w-full h-full flex items-center justify-center animate-gradient-shift"
              style={{ background: gradient }}
            >
              <span className="text-5xl opacity-30">{icon}</span>
            </div>
          )}
          
          {/* Hover Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-4">
            <div className="flex items-center justify-between w-full">
              <span className="text-white text-sm font-medium flex items-center">
                查看详情
                <svg className="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </span>
              
              {/* 快捷下载按钮 */}
              <button
                onClick={handleQuickDownload}
                disabled={isDownloading}
                className="w-8 h-8 rounded-full bg-fg-gold/90 hover:bg-fg-gold flex items-center justify-center transition-all hover:scale-110 active:scale-95"
                title="快速下载"
              >
                {isDownloading ? (
                  <svg className="w-4 h-4 text-fg-bg animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <svg className="w-4 h-4 text-fg-bg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Animated border glow on hover */}
          <div className="absolute inset-0 border-2 border-transparent group-hover:border-fg-gold/50 rounded-lg transition-all duration-300 pointer-events-none" />
          
          {/* 下载量显示 - 右下角 */}
          {downloadCount > 0 && (
            <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-sm rounded-full px-2 py-0.5 flex items-center gap-1">
              <span className="text-fg-gold text-xs">📥</span>
              <span className="text-fg-gold text-xs font-medium">{downloadCount}</span>
            </div>
          )}
        </div>
      </div>
    </Link>
  )
}
