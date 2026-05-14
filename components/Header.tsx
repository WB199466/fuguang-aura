'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

const categories = [
  { slug: 'landscape', name: '风景', icon: '🏔️' },
  { slug: 'anime', name: '动漫', icon: '🎭' },
  { slug: 'abstract', name: '抽象', icon: '🎨' },
  { slug: 'people', name: '人物', icon: '👤' },
  { slug: 'animals', name: '动物', icon: '🐉' },
  { slug: 'tech', name: '科技', icon: '🤖' },
  { slug: 'minimalist', name: '简约', icon: '◻️' },
  { slug: 'art', name: '艺术', icon: '🖼️' },
]

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const router = useRouter()

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`)
      setSearchQuery('')
      setIsSearchOpen(false)
    }
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-fg-bg/95 backdrop-blur-md border-b border-fg-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center space-x-2">
            <span 
              className="text-2xl font-bold logo-gradient" 
              style={{ fontFamily: 'Orbitron, sans-serif' }}
            >
              浮光
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-1">
            <Link 
              href="/" 
              className="nav-link px-4 py-2 text-sm font-medium rounded-lg hover:bg-fg-card transition-colors"
            >
              首页
            </Link>

            {/* 分类下拉菜单 */}
            <div className="relative group">
              <button className="nav-link px-4 py-2 text-sm font-medium rounded-lg hover:bg-fg-card transition-colors flex items-center">
                <span>分类</span>
                <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <div className="absolute top-full left-0 mt-2 w-56 bg-fg-card border border-fg-border rounded-xl shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200">
                <div className="py-2 max-h-80 overflow-y-auto">
                  {categories.map((cat) => (
                    <Link
                      key={cat.slug}
                      href={`/category/${cat.slug}`}
                      className="flex items-center px-4 py-2 hover:bg-fg-card-hover hover:text-fg-gold transition-colors"
                    >
                      <span className="mr-3 text-lg">{cat.icon}</span>
                      <span>{cat.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <Link 
              href="/search" 
              className="nav-link px-4 py-2 text-sm font-medium rounded-lg hover:bg-fg-card transition-colors"
            >
              搜索
            </Link>

            <Link 
              href="/about" 
              className="nav-link px-4 py-2 text-sm font-medium rounded-lg hover:bg-fg-card transition-colors"
            >
              关于
            </Link>
          </nav>

          {/* Search & Mobile Menu */}
          <div className="flex items-center space-x-2">
            {/* Search Button */}
            <button
              onClick={() => setIsSearchOpen(!isSearchOpen)}
              className="p-2 text-fg-text-secondary hover:text-fg-gold transition-colors rounded-lg hover:bg-fg-card"
              aria-label="搜索"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>

            {/* Mobile Menu Button */}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="md:hidden p-2 text-fg-text-secondary hover:text-fg-gold transition-colors rounded-lg hover:bg-fg-card"
              aria-label="菜单"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {isMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Search Bar (Expandable) */}
        {isSearchOpen && (
          <div className="pb-4 animate-fade-in">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索壁纸..."
                  className="w-full px-4 py-2 bg-fg-card border border-fg-border rounded-lg text-fg-text placeholder-fg-text-secondary focus:outline-none focus:border-fg-gold transition-colors"
                  autoFocus
                />
                <button
                  type="submit"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-fg-gold hover:text-fg-text transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Mobile Menu */}
        {isMenuOpen && (
          <div className="md:hidden py-4 border-t border-fg-border animate-fade-in">
            <nav className="flex flex-col space-y-2">
              <Link 
                href="/" 
                className="px-4 py-2 text-fg-text hover:bg-fg-card hover:text-fg-gold rounded-lg transition-colors"
                onClick={() => setIsMenuOpen(false)}
              >
                首页
              </Link>
              <Link 
                href="/phone" 
                className="px-4 py-2 text-fg-gold font-semibold hover:bg-fg-gold/10 rounded-lg transition-colors flex items-center"
                onClick={() => setIsMenuOpen(false)}
              >
                📱 手机壁纸
              </Link>
              <Link 
                href="/desktop" 
                className="px-4 py-2 text-fg-gold font-semibold hover:bg-fg-gold/10 rounded-lg transition-colors flex items-center"
                onClick={() => setIsMenuOpen(false)}
              >
                💻 电脑壁纸
              </Link>
              <div className="px-4 py-2 text-fg-text-secondary text-sm">分类</div>
              <div className="pl-4 flex flex-col space-y-1">
                {categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/category/${cat.slug}`}
                    className="px-4 py-2 text-fg-text hover:bg-fg-card hover:text-fg-gold rounded-lg transition-colors flex items-center"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    <span className="mr-2">{cat.icon}</span>
                    {cat.name}
                  </Link>
                ))}
              </div>
              <Link 
                href="/about" 
                className="px-4 py-2 text-fg-text hover:bg-fg-card hover:text-fg-gold rounded-lg transition-colors"
                onClick={() => setIsMenuOpen(false)}
              >
                关于
              </Link>
            </nav>
          </div>
        )}
      </div>
    </header>
  )
}
