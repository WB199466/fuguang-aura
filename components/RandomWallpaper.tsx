'use client'

import { useRouter } from 'next/navigation'
import { wallpapers } from '@/lib/data'

export default function RandomWallpaper() {
  const router = useRouter()

  const handleRandom = () => {
    const randomIndex = Math.floor(Math.random() * wallpapers.length)
    const randomWallpaper = wallpapers[randomIndex]
    router.push(`/wallpaper/${randomWallpaper.id}`)
  }

  return (
    <div className="card-base p-3">
      <h3 className="text-lg font-semibold text-fg-text mb-3 flex items-center">
        <span className="mr-2">🎲</span>
        随机发现
      </h3>
      <button
        onClick={handleRandom}
        className="w-full py-3 px-6 bg-gradient-to-r from-fg-gold to-yellow-500 text-fg-bg font-semibold rounded-lg hover:shadow-lg hover:shadow-fg-gold/30 transition-all active:scale-95"
      >
        🎲 随机壁纸
      </button>
    </div>
  )
}
