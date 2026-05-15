'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { incrementDownload, getDownloadCount } from '@/lib/download-stats'

interface WallpaperCardProps {
  id: string
  image: string
  thumbnail?: string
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

export default function WallpaperCard({ id, image, thumbnail, category, tags, aspectRatio = '16:9' }: WallpaperCardProps) {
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

  // 快捷下载功能 - 下载原图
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
              // 优先使用缩略图加载，hover时预加载原图
              src={thumbnail || image}
              data-src={image}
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
              className="absolute inset-0 flex items-center justify-center animate-gradient-shift"
              style={{ background: gradient }}
            >
              <span className="text-5xl opacity-30">{icon}</span>
            </div>
          )}
          
          {/* 悬停时显示下载按钮 */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
            <button
              onClick={handleQuickDownload}
              disabled={isDownloading}
              className="px-4 py-2 bg-fg-gold text-black rounded-lg font-medium hover:bg-fg-gold/90 transition-colors flex items-center gap-2"
            >
              {isDownloading ? (
                <>
                  <span className="animate-spin">⏳</span>
                  <span>下载中...</span>
                </>
              ) : (
                <>
                  <span>⬇️</span>
                  <span>下载</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </Link>
  )
}
