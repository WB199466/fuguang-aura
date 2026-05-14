import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center relative overflow-hidden">
      {/* 动态浮动光点背景 */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="floating-orb floating-orb-1" />
        <div className="floating-orb floating-orb-2" />
        <div className="floating-orb floating-orb-3" />
        <div className="floating-orb floating-orb-4" />
        <div className="floating-orb floating-orb-5" />
      </div>

      <div className="text-center relative z-10">
        {/* 大号404 - 金色渐变文字 + 发光效果 */}
        <div className="mb-6">
          <h1 
            className="text-9xl md:text-[12rem] font-bold logo-gradient text-glow animate-logo-glow"
            style={{ fontFamily: 'Orbitron, sans-serif', lineHeight: 1 }}
          >
            404
          </h1>
        </div>

        {/* 调性文案 */}
        <h2 className="text-2xl md:text-3xl font-bold text-fg-text mb-4">
          这片光影似乎飘散了
        </h2>
        <p className="text-fg-text-secondary mb-8 max-w-md mx-auto">
          您访问的页面不存在或已被移除，也许它正在另一个时空等待被发现
        </p>

        {/* 返回首页按钮 */}
        <Link href="/" className="btn-gold inline-flex items-center gap-2 px-8 py-3 text-lg">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
          返回首页
        </Link>

        {/* 装饰性浮动元素 */}
        <div className="mt-12 flex justify-center gap-4">
          <span className="text-4xl opacity-30 animate-float-blob">🏔️</span>
          <span className="text-4xl opacity-30 animate-float-blob-delay-1">🎭</span>
          <span className="text-4xl opacity-30 animate-float-blob-delay-2">✨</span>
        </div>
      </div>
    </div>
  )
}
