'use client'

import Link from 'next/link'
import { useState, useEffect, useRef } from 'react'
import { wallpapers } from '@/lib/data'

export default function FeaturedSection() {
  // 取前4张作为精选
  const featuredWallpapers = wallpapers.slice(0, 4)
  const [isLoaded, setIsLoaded] = useState<Record<string, boolean>>({})

  return (
    <section className="py-8">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-fg-text flex items-center">
          <span className="w-1 h-6 bg-fg-gold mr-3"></span>
          ✨ 编辑精选
        </h2>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {featuredWallpapers.map((wallpaper, index) => (
          <Link
            key={wallpaper.id}
            href={`/wallpaper/${wallpaper.id}`}
            className="group relative overflow-hidden rounded-xl featured-border"
          >
            <div 
              className="relative overflow-hidden transition-all duration-500"
              style={{ aspectRatio: '16/9' }}
            >
              <img
                src={wallpaper.image}
                alt=""
                loading="lazy"
                className={`w-full h-full object-cover transition-all duration-500 group-hover:scale-110 ${
                  isLoaded[wallpaper.id] ? 'opacity-100' : 'opacity-0'
                }`}
                onLoad={() => setIsLoaded(prev => ({ ...prev, [wallpaper.id]: true }))}
              />
              {/* Skeleton */}
              {!isLoaded[wallpaper.id] && (
                <div className="absolute inset-0 skeleton-shimmer bg-fg-card animate-pulse" />
              )}
              
              {/* 暗色渐变遮罩 - hover时显示分类名 */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              
              {/* 分类名 - hover时显示 */}
              <div className="absolute bottom-0 left-0 right-0 p-3 translate-y-full group-hover:translate-y-0 transition-transform duration-300">
                <span className="text-white text-xs font-medium bg-fg-gold/90 px-2 py-1 rounded-full">
                  {wallpaper.category}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
