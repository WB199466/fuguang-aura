'use client'

import { useEffect, useRef } from 'react'

interface CarouselItem {
  image: string
  thumbnail?: string
}

interface HeroCarouselProps {
  topItems: CarouselItem[]
  bottomItems: CarouselItem[]
}

// 占位渐变背景
const gradients = [
  'linear-gradient(135deg, #8B0000 0%, #DAA520 100%)',
  'linear-gradient(135deg, #0D1B2A 0%, #00CED1 100%)',
  'linear-gradient(135deg, #E91E63 0%, #9C27B0 100%)',
  'linear-gradient(135deg, #1a472a 0%, #87CEEB 100%)',
  'linear-gradient(135deg, #9C27B0 0%, #FF9800 100%)',
  'linear-gradient(135deg, #1B5E20 0%, #8BC34A 100%)',
  'linear-gradient(135deg, #37474F 0%, #B0BEC5 100%)',
  'linear-gradient(135deg, #BF360C 0%, #FF6D00 100%)',
]

export default function HeroCarousel({ topItems, bottomItems }: HeroCarouselProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const row1Ref = useRef<HTMLDivElement>(null)
  const row2Ref = useRef<HTMLDivElement>(null)
  // 使用 ref 存储暂停状态，避免动画循环中触发重渲染
  const isPausedRef = useRef(false)
  const positionRef = useRef(0)
  const animationRef = useRef<number>()

  // 如果没有图片，用渐变占位
  const displayTopItems = topItems.length > 0 
    ? topItems 
    : gradients.map((g, i) => ({ image: '', gradient: g, id: i }))
  
  const displayBottomItems = bottomItems.length > 0 
    ? bottomItems 
    : gradients.map((g, i) => ({ image: '', gradient: g, id: i + 100 }))

  // 自动丝滑滚动 - 使用 transform 替代 scrollLeft
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    
    // 上下两行独立判断，但同步滚动
    const totalItems = Math.max(displayTopItems.length, displayBottomItems.length)
    if (totalItems <= 2) return

    const itemWidth = container.offsetWidth / 3 // 每项宽度
    let lastTime = performance.now()
    const speed = 60 // pixels per second

    const scroll = (currentTime: number) => {
      if (!isPausedRef.current) {
        const deltaTime = (currentTime - lastTime) / 1000 // 转换为秒
        lastTime = currentTime
        
        positionRef.current += speed * deltaTime
        // 无缝循环：滚到一半时重置
        const totalWidth = itemWidth * totalItems
        if (positionRef.current >= totalWidth) {
          positionRef.current = 0
        }
        // 使用 translate3d 启用 GPU 加速，同时移动两行
        const translateX = `translate3d(-${positionRef.current}px, 0, 0)`
        if (row1Ref.current) {
          row1Ref.current.style.transform = translateX
        }
        if (row2Ref.current) {
          row2Ref.current.style.transform = translateX
        }
      } else {
        lastTime = performance.now()
      }
      animationRef.current = requestAnimationFrame(scroll)
    }

    animationRef.current = requestAnimationFrame(scroll)
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [displayTopItems.length, displayBottomItems.length])

  // 鼠标悬停暂停
  const handleMouseEnter = () => {
    isPausedRef.current = true
  }

  const handleMouseLeave = () => {
    isPausedRef.current = false
  }

  // 为无缝循环，将数据复制一份
  const loopTopItems = [...displayTopItems, ...displayTopItems]
  const loopBottomItems = [...displayBottomItems, ...displayBottomItems]

  return (
    <div 
      ref={containerRef}
      className="relative w-full overflow-hidden"
      style={{ height: '33.33vh', minHeight: '200px' }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* 灰化遮罩层 - 让背景图变暗 */}
      <div className="absolute inset-0 bg-black/40 z-10 pointer-events-none" />
      
      {/* 顶部和底部渐变遮罩 - 增加层次感 */}
      <div className="absolute inset-0 z-10 pointer-events-none" 
        style={{ background: 'linear-gradient(to bottom, rgba(10,10,10,0.3) 0%, transparent 20%, transparent 80%, rgba(10,10,10,0.6) 100%)' }} 
      />

      {/* 第一行 - 上排，显示 topItems，从右到左滚动 */}
      <div className="absolute top-0 left-0 right-0 overflow-hidden" style={{ height: '50%' }}>
        <div 
          ref={row1Ref}
          className="flex items-center h-full"
          style={{ willChange: 'transform' }}
        >
          {loopTopItems.map((item, index) => {
            const gradientIndex = index % gradients.length
            return (
              <div 
                key={`row1-${index}`} 
                className="flex-shrink-0 h-[90%] mx-1 rounded-lg overflow-hidden"
                style={{ width: '25vw', minWidth: '180px', aspectRatio: '16/9' }}
              >
                {'image' in item && item.image ? (
                  // 使用缩略图（960px宽的轮播图缩略图）
                  <img 
                    src={'thumbnail' in item ? (item.thumbnail || item.image) : item.image} 
                    alt="" 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div 
                    className="w-full h-full animate-gradient-shift"
                    style={{ background: ('gradient' in item ? item.gradient : gradients[gradientIndex]) as string }}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* 第二行 - 下排，显示 bottomItems，错位半张图 */}
      <div className="absolute bottom-0 left-0 right-0 overflow-hidden" style={{ height: '50%' }}>
        {/* 偏移半张图片形成砖砌效果 */}
        <div 
          ref={row2Ref}
          className="flex items-center h-full"
          style={{ 
            willChange: 'transform',
            marginLeft: `calc(12.5vw / 2)`,
          }}
        >
          {loopBottomItems.map((item, index) => {
            const gradientIndex = index % gradients.length
            return (
              <div 
                key={`row2-${index}`} 
                className="flex-shrink-0 h-[90%] mx-1 rounded-lg overflow-hidden"
                style={{ width: '25vw', minWidth: '180px', aspectRatio: '16/9' }}
              >
                {'image' in item && item.image ? (
                  // 使用缩略图（960px宽的轮播图缩略图）
                  <img 
                    src={'thumbnail' in item ? (item.thumbnail || item.image) : item.image} 
                    alt="" 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div 
                    className="w-full h-full animate-gradient-shift"
                    style={{ background: ('gradient' in item ? item.gradient : gradients[gradientIndex]) as string }}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
