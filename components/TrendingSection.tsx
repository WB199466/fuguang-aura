'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import Link from 'next/link'
import { wallpapers } from '@/lib/data'
import { getDownloadCount } from '@/lib/download-stats'

export default function TrendingSection() {
  // 按下载量排序，无下载量的随机排列
  const [sortedWallpapers, setSortedWallpapers] = useState(wallpapers.slice(0, 12))
  
  // 组件挂载后获取下载数据并重新排序
  useEffect(() => {
    const sorted = [...wallpapers].sort((a, b) => {
      const countA = getDownloadCount(a.id)
      const countB = getDownloadCount(b.id)
      if (countA !== countB) return countB - countA
      // 无下载量的随机排
      return Math.random() - 0.5
    })
    setSortedWallpapers(sorted.slice(0, 12))
  }, [])

  const trendingWallpapers = sortedWallpapers
  const containerRef = useRef<HTMLDivElement>(null)
  const positionRef = useRef(0)
  const isPausedRef = useRef(false)
  const animationRef = useRef<number>()
  
  // 滚动速度（像素/秒）
  const speed = 0.5
  // 每项宽度（包含间距）
  const itemWidth = 160 + 16
  // 元素引用用于直接操作 DOM
  const contentRef = useRef<HTMLDivElement>(null)

  const animate = useCallback(() => {
    if (!contentRef.current || !containerRef.current) return
    
    if (!isPausedRef.current) {
      positionRef.current += speed
      // 当滚动完一轮时重置
      const totalWidth = itemWidth * trendingWallpapers.length
      if (positionRef.current >= totalWidth) {
        positionRef.current = 0
      }
      // 直接设置 transform，使用 translate3d 启用 GPU 加速
      contentRef.current.style.transform = `translate3d(-${positionRef.current}px, 0, 0)`
    }
    
    animationRef.current = requestAnimationFrame(animate)
  }, [trendingWallpapers.length])

  useEffect(() => {
    animationRef.current = requestAnimationFrame(animate)
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [animate])

  const handleMouseEnter = () => {
    isPausedRef.current = true
  }

  const handleMouseLeave = () => {
    isPausedRef.current = false
  }

  return (
    <section className="py-16">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-fg-text flex items-center">
          <span className="w-1 h-6 bg-fg-gold mr-3"></span>
          🔥 热门排行
        </h2>
      </div>
      
      {/* 滚动容器 */}
      <div 
        ref={containerRef}
        className="relative overflow-hidden"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* 渐变遮罩 - 左 */}
        <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-fg-bg to-transparent z-10 pointer-events-none" />
        {/* 渐变遮罩 - 右 */}
        <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-fg-bg to-transparent z-10 pointer-events-none" />
        
        {/* 滚动内容 - 连续两份实现无限滚动，使用 GPU 加速 */}
        <div 
          ref={contentRef}
          className="flex gap-4"
          style={{ 
            willChange: 'transform',
          }}
        >
          {/* 第一份 */}
          {trendingWallpapers.map((wallpaper, index) => (
            <Link
              key={`first-${wallpaper.id}`}
              href={`/wallpaper/${wallpaper.id}`}
              className="flex-shrink-0 group cursor-pointer"
              style={{ width: '160px' }}
            >
              <div className="relative overflow-hidden rounded-lg mb-2">
                <div 
                  className="relative overflow-hidden border-2 border-transparent group-hover:border-fg-gold/50 transition-all"
                  style={{ aspectRatio: '9/16' }}
                >
                  <img
                    // 使用缩略图
                    src={wallpaper.thumbnail || wallpaper.image}
                    alt=""
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {/* 排名序号 - 金色渐变背景 */}
                  <div className="absolute top-2 left-2">
                    <span 
                      className="rank-badge-gold"
                    >
                      {index + 1}
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-xs text-fg-text-secondary truncate group-hover:text-fg-gold transition-colors">
                {wallpaper.category}
              </p>
            </Link>
          ))}
          
          {/* 第二份（重复） */}
          {trendingWallpapers.map((wallpaper, index) => (
            <Link
              key={`second-${wallpaper.id}`}
              href={`/wallpaper/${wallpaper.id}`}
              className="flex-shrink-0 group cursor-pointer"
              style={{ width: '160px' }}
            >
              <div className="relative overflow-hidden rounded-lg mb-2">
                <div 
                  className="relative overflow-hidden border-2 border-transparent group-hover:border-fg-gold/50 transition-all"
                  style={{ aspectRatio: '9/16' }}
                >
                  <img
                    // 使用缩略图
                    src={wallpaper.thumbnail || wallpaper.image}
                    alt=""
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {/* 排名序号 - 金色渐变背景 */}
                  <div className="absolute top-2 left-2">
                    <span 
                      className="rank-badge-gold"
                    >
                      {index + 1}
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-xs text-fg-text-secondary truncate group-hover:text-fg-gold transition-colors">
                {wallpaper.category}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
