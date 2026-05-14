'use client'

import { useEffect, useCallback } from 'react'

interface LightboxProps {
  src: string
  alt?: string
  isOpen: boolean
  onClose: () => void
}

export default function Lightbox({ src, alt = '', isOpen, onClose }: LightboxProps) {
  // ESC键关闭
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose()
    }
  }, [onClose])

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      // 防止背景滚动
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [isOpen, handleKeyDown])

  if (!isOpen) return null

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center"
      onClick={onClose}
    >
      {/* 黑色半透明遮罩 */}
      <div className="absolute inset-0 bg-black/90 backdrop-blur-sm animate-fade-in" />
      
      {/* 关闭按钮 */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 z-10 w-12 h-12 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-all text-white/80 hover:text-white"
        aria-label="关闭"
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      {/* 图片容器 */}
      <div 
        className="relative max-w-[90vw] max-h-[90vh] animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={src}
          alt={alt}
          className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
          style={{
            boxShadow: '0 0 60px rgba(201, 169, 110, 0.2)'
          }}
        />
        {/* 底部提示 */}
        <div className="absolute bottom-0 left-0 right-0 text-center py-3 text-white/60 text-sm bg-gradient-to-t from-black/60 to-transparent rounded-b-lg">
          点击任意区域或按 ESC 关闭 · 可右键保存图片
        </div>
      </div>
    </div>
  )
}
