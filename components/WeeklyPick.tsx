'use client'

import Link from 'next/link'
import { useState } from 'react'
import { wallpapers, categories } from '@/lib/data'

const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export default function WeeklyPick() {
  const today = new Date()
  const dayOfWeek = weekdays[today.getDay()]
  
  // 取每个分类的第一张壁纸作为每周精选
  const categoryFirstItems = categories.slice(0, 1).map(cat => {
    const firstWallpaper = wallpapers.find(w => w.category === cat.slug)
    return { category: cat, wallpaper: firstWallpaper }
  }).filter(item => item.wallpaper)

  const weeklyPick = categoryFirstItems[0]
  const [isLoaded, setIsLoaded] = useState(false)

  if (!weeklyPick || !weeklyPick.wallpaper) return null

  return (
    <div className="card-base p-3">
      <h3 className="text-lg font-semibold text-fg-text mb-3 flex items-center">
        <span className="mr-2">📅</span>
        每周精选
      </h3>
      <div className="relative group overflow-hidden rounded-lg">
        <Link href={`/wallpaper/${weeklyPick.wallpaper.id}`}>
          <div 
            className="relative overflow-hidden"
            style={{ aspectRatio: '16/9' }}
          >
            <img
              src={weeklyPick.wallpaper.image}
              alt={weeklyPick.category.name}
              loading="lazy"
              className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-105 ${
                isLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              onLoad={() => setIsLoaded(true)}
            />
            {/* Skeleton */}
            {!isLoaded && (
              <div className="absolute inset-0 skeleton-shimmer bg-fg-card animate-pulse" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            <div className="absolute bottom-3 left-3 right-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs px-2 py-0.5 bg-fg-gold/90 text-fg-bg rounded-full font-medium">
                  {dayOfWeek}
                </span>
                <span className="text-xs px-2 py-0.5 bg-white/20 text-white rounded-full">
                  {weeklyPick.category.icon} {weeklyPick.category.name}
                </span>
              </div>
            </div>
          </div>
        </Link>
      </div>
    </div>
  )
}
