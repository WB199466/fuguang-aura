import Link from 'next/link'

export default function Footer() {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="bg-fg-card border-t border-fg-border mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="md:col-span-1">
            <h3 
              className="text-2xl font-bold logo-gradient mb-4"
              style={{ fontFamily: 'Orbitron, sans-serif' }}
            >
              浮光
            </h3>
            <p className="text-fg-text-secondary text-sm leading-relaxed">
              专注AI生成高质量壁纸<br />
              每一张都是独一无二的艺术创作
            </p>
          </div>

          {/* Browse */}
          <div>
            <h4 className="text-fg-text font-semibold mb-4">浏览</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/" className="text-fg-text-secondary hover:text-fg-gold transition-colors text-sm flex items-center group">
                  <svg className="w-4 h-4 mr-2 text-fg-gold/50 group-hover:text-fg-gold transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                  </svg>
                  首页
                </Link>
              </li>
              <li>
                <Link href="/search" className="text-fg-text-secondary hover:text-fg-gold transition-colors text-sm flex items-center group">
                  <svg className="w-4 h-4 mr-2 text-fg-gold/50 group-hover:text-fg-gold transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  搜索
                </Link>
              </li>
              <li>
                <Link href="/about" className="text-fg-text-secondary hover:text-fg-gold transition-colors text-sm flex items-center group">
                  <svg className="w-4 h-4 mr-2 text-fg-gold/50 group-hover:text-fg-gold transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  关于
                </Link>
              </li>
            </ul>
          </div>

          {/* Categories */}
          <div>
            <h4 className="text-fg-text font-semibold mb-4">热门分类</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/category/people" className="text-fg-text-secondary hover:text-fg-gold transition-colors text-sm">
                  👤 人物
                </Link>
              </li>
              <li>
                <Link href="/category/landscape" className="text-fg-text-secondary hover:text-fg-gold transition-colors text-sm">
                  🏔️ 风景
                </Link>
              </li>
              <li>
                <Link href="/category/tech" className="text-fg-text-secondary hover:text-fg-gold transition-colors text-sm">
                  🤖 科技
                </Link>
              </li>
              <li>
                <Link href="/category/abstract" className="text-fg-text-secondary hover:text-fg-gold transition-colors text-sm">
                  🎨 抽象
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-fg-text font-semibold mb-4">联系我们</h4>
            <p className="text-fg-text-secondary text-sm mb-2">
              如有问题或建议，欢迎联系：
            </p>
            <a 
              href="mailto:contact@fuguang.wiki" 
              className="text-fg-gold hover:underline text-sm flex items-center group"
            >
              <svg className="w-4 h-4 mr-2 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              contact@fuguang.wiki
            </a>
          </div>
        </div>

        <div className="border-t border-fg-border mt-8 pt-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-fg-text-secondary text-sm">
              © {currentYear} 浮光壁纸站. All rights reserved.
            </p>
            <p className="text-fg-text-secondary/50 text-xs">
              本站点所有壁纸均为AI生成，供个人免费使用
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
