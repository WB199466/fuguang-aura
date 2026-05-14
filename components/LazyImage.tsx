'use client'

import { useState, useEffect, useRef } from 'react'

interface LazyImageProps {
  src: string
  alt: string
  className?: string
  style?: React.CSSProperties
  fallbackGradient?: string
  fallbackIcon?: string
  aspectRatio?: string
  onClick?: () => void
}

export default function LazyImage({
  src,
  alt,
  className = '',
  style = {},
  fallbackGradient,
  fallbackIcon,
  aspectRatio,
  onClick
}: LazyImageProps) {
  const [isLoaded, setIsLoaded] = useState(false)
  const [hasError, setHasError] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    // 重置状态当src改变时
    setIsLoaded(false)
    setHasError(false)
    
    // 检查图片是否已经在缓存中
    if (imgRef.current?.complete) {
      setIsLoaded(true)
    }
  }, [src])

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
      {!isLoaded && (
        <div 
          className="absolute inset-0 skeleton-shimmer"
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
          src={src}
          alt={alt}
          loading="lazy"
          className={`w-full h-full object-cover transition-opacity duration-500 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
          onLoad={handleLoad}
          onError={handleError}
        />
      )}
    </div>
  )
}
