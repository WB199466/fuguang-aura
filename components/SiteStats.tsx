'use client'

import { wallpapers, categories } from '@/lib/data'

export default function SiteStats() {
  const totalWallpapers = wallpapers.length
  const totalCategories = categories.length

  return (
    <div className="card-base p-3">
      <h3 className="text-lg font-semibold text-fg-text mb-3 flex items-center">
        <span className="mr-2">📊</span>
        站点统计
      </h3>
      <div className="grid grid-cols-3 gap-2">
        <div className="text-center p-2 bg-fg-bg/50 rounded-lg">
          <div className="text-2xl font-bold text-fg-gold">{totalWallpapers}</div>
          <div className="text-xs text-fg-text-secondary">壁纸总数</div>
        </div>
        <div className="text-center p-2 bg-fg-bg/50 rounded-lg">
          <div className="text-2xl font-bold text-fg-gold">{totalCategories}</div>
          <div className="text-xs text-fg-text-secondary">分类</div>
        </div>
        <div className="text-center p-2 bg-fg-bg/50 rounded-lg">
          <div className="text-2xl font-bold text-fg-gold">∞</div>
          <div className="text-xs text-fg-text-secondary">持续更新</div>
        </div>
      </div>
    </div>
  )
}
