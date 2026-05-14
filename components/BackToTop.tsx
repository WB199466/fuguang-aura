'use client'

import { useState, useEffect } from 'react'

export default function BackToTop() {
  const [isVisible, setIsVisible] = useState(false)

  // 监听滚动
  useEffect(() => {
    const toggleVisibility = () => {
      if (window.scrollY > 300) {
        setIsVisible(true)
      } else {
        setIsVisible(false)
      }
    }

    window.addEventListener('scroll', toggleVisibility)
    return () => window.removeEventListener('scroll', toggleVisibility)
  }, [])

  // 平滑回到顶部
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }

  if (!isVisible) return null

  return (
    <button
      onClick={scrollToTop}
      className="fixed right-6 bottom-12 z-50 w-12 h-12 rounded-full bg-gradient-to-br from-fg-gold to-yellow-500 flex items-center justify-center shadow-lg hover:shadow-xl hover:shadow-fg-gold/30 transition-all duration-300 hover:scale-110 active:scale-95 group"
      aria-label="回到顶部"
      style={{
        boxShadow: '0 4px 20px rgba(201, 169, 110, 0.4)'
      }}
    >
      {/* 向上箭头图标 */}
      <svg 
        className="w-5 h-5 text-fg-bg transition-transform duration-300 group-hover:-translate-y-1" 
        fill="none" 
        stroke="currentColor" 
        viewBox="0 0 24 24"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
      </svg>
      
      {/* 发光效果 */}
      <span className="absolute inset-0 rounded-full bg-fg-gold/30 blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
    </button>
  )
}
