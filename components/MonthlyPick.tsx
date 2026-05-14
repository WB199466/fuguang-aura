'use client'

import Link from 'next/link'
import { useState } from 'react'
import { wallpapers, categories } from '@/lib/data'

export default function MonthlyPick() {
  const now = new Date()
  const monthName = `${now.getMonth() + 1}月精选`
  
  // 取第2个分类的第一张壁纸作为月度精选
  const categoryItem = categories.slice(1, 2).map(cat => {
    const wallpaper = wallpapers.find(w => w.category === cat.slug)
    return { category: cat, wallpaper }
  }).filter(item => item.wallpaper)[0]

  const [isLoaded, setIsLoaded] = useState(false)

  if (!categoryItem || !categoryItem.wallpaper) return null

  return (
    <div className="card-base p-3">
      <h3 className="text-lg font-semibold text-fg-text mb-3 flex items-center">
        <span className="mr-2">🏆</span>
        {monthName}
      </h3>
      <div className="relative group overflow-hidden rounded-lg">
        <Link href={`/wallpaper/${categoryItem.wallpaper.id}`}>
          <div className="relative overflow-hidden" style={{ aspectRatio: '16/9' }}>
            <img
              src={categoryItem.wallpaper.image}
              alt={categoryItem.category.name}
              loading="lazy"
              className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-105 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
              onLoad={() => setIsLoaded(true)}
            />
            {!isLoaded && (
              <div className="absolute inset-0 skeleton-shimmer bg-fg-card animate-pulse" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            <div className="absolute bottom-3 left-3 right-3">
              <div className="flex items-center gap-2">
                <span className="text-xs px-2 py-0.5 bg-fg-gold/90 text-fg-bg rounded-full font-medium">
                  🏆 {monthName}
                </span>
                <span className="text-xs px-2 py-0.5 bg-white/20 text-white rounded-full">
                  {categoryItem.category.icon} {categoryItem.category.name}
                </span>
              </div>
            </div>
          </div>
        </Link>
      </div>
    </div>
  )
}
