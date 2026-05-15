'use client'

import { useState, useEffect, useRef } from 'react'

interface LazyImageProps {
  src: string
  thumbnailSrc?: string
  alt: string
  className?: string
  style?: React.CSSProperties
  fallbackGradient?: string
  fallbackIcon?: string
  aspectRatio?: string
  onClick?: () => void
  blurPlaceholder?: boolean
}

export default function LazyImage({
  src,
  thumbnailSrc,
  alt,
  className = '',
  style = {},
  fallbackGradient,
  fallbackIcon,
  aspectRatio,
  onClick,
  blurPlaceholder = true
}: LazyImageProps) {
  const [isLoaded, setIsLoaded] = useState(false)
  const [isHighResLoaded, setIsHighResLoaded] = useState(false)
  const [hasError, setHasError] = useState(false)
  const [currentSrc, setCurrentSrc] = useState('')
  const imgRef = useRef<HTMLImageElement>(null)
  const highResImgRef = useRef<HTMLImageElement | null>(null)
  const observerRef = useRef<IntersectionObserver | null>(null)

  // 确定加载源：优先使用缩略图
  useEffect(() => {
    // 重置状态当src改变时
    setIsLoaded(false)
    setIsHighResLoaded(false)
    setHasError(false)
    setCurrentSrc(thumbnailSrc || src)
    
    // 检查图片是否已经在缓存中
    if (imgRef.current?.complete) {
      setIsLoaded(true)
    }
  }, [src, thumbnailSrc])

  // 渐进式加载：当缩略图加载完成后，延迟加载高清图
  useEffect(() => {
    if (!thumbnailSrc || !src || hasError) return
    
    // 预加载高清图片
    const highResImg = new Image()
    highResImgRef.current = highResImg
    
    highResImg.onload = () => {
      // 只有当缩略图已经加载完成时才切换到高清图
      if (isLoaded) {
        setCurrentSrc(src)
        setIsHighResLoaded(true)
      }
    }
    
    highResImg.onerror = () => {
      // 高清图加载失败，保持缩略图
      console.warn('高清图片加载失败:', src)
    }
    
    highResImg.src = src
    
    return () => {
      if (highResImgRef.current) {
        highResImgRef.current.onload = null
        highResImgRef.current.onerror = null
      }
    }
  }, [src, thumbnailSrc, isLoaded, hasError])

  const handleLoad = () => {
    setIsLoaded(true)
  }

  const handleError = () => {
    setHasError(true)
    setIsLoaded(true)
  }

  const containerStyle: React.CSSProperties = {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#1a1a1a',
    ...(aspectRatio ? { aspectRatio } : {}),
    ...style
  }

  return (
    <div 
      className={`lazy-image-container ${className}`} 
      style={containerStyle}
      onClick={onClick}
    >
      {/* Skeleton占位 - 加载中显示 */}
      {!isLoaded && !hasError && (
        <div 
          className={`absolute inset-0 skeleton-shimmer ${blurPlaceholder ? 'blur-sm' : ''}`}
          style={{
            background: fallbackGradient || 'linear-gradient(135deg, #1a1a1a 0%, #2a2a2a 50%, #1a1a1a 100%)'
          }}
        />
      )}

      {/* 错误占位 */}
      {hasError && fallbackGradient && (
        <div 
          className="absolute inset-0 flex items-center justify-center animate-gradient-shift"
          style={{ background: fallbackGradient }}
        >
          {fallbackIcon && (
            <span className="text-5xl opacity-30">{fallbackIcon}</span>
          )}
        </div>
      )}

      {/* 实际图片 */}
      {!hasError && (
        <img
          ref={imgRef}
          src={currentSrc}
          alt={alt}
          loading="lazy"
          className={`w-full h-full object-cover transition-opacity duration-500 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${isHighResLoaded ? 'scale-100' : 'scale-[1.02]'}`}
          onLoad={handleLoad}
          onError={handleError}
        />
      )}
    </div>
  )
}
