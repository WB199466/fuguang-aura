import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '关于浮光',
  description: '了解浮光壁纸站——专注AI生成高质量壁纸的视觉艺术平台。我们利用先进的AI绘画技术创作独特且高质量的壁纸作品。',
  openGraph: {
    title: '关于浮光',
    description: '专注AI生成高质量壁纸的视觉艺术平台',
  },
}

export default function AboutPage() {
  return (
    <div className="min-h-screen py-12 bg-grid-pattern">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-16 animate-fade-in">
          <h1 
            className="text-5xl md:text-6xl font-bold mb-6 text-glow logo-gradient"
            style={{ fontFamily: 'Orbitron, sans-serif' }}
          >
            关于浮光
          </h1>
          <p className="text-fg-text-secondary text-lg">
            专注AI生成高质量壁纸的视觉艺术平台
          </p>
        </div>

        {/* Content */}
        <div className="space-y-12">
          {/* Introduction */}
          <section className="bg-fg-card border border-fg-border rounded-2xl p-8 card-hover animate-fade-in">
            <h2 className="text-2xl font-bold text-fg-text mb-4 flex items-center">
              <span className="w-1 h-6 bg-fg-gold mr-3"></span>
              我们做什么
            </h2>
            <div className="text-fg-text-secondary leading-relaxed space-y-4">
              <p>
                <strong className="text-fg-text">浮光</strong>是一个专注于AI生成壁纸的分享平台。我们利用先进的AI绘画技术（Midjourney、FLUX等），创作出独特且高质量的壁纸作品。
              </p>
              <p>
                每一张壁纸都经过精心设计，包含完整的正向提示词、负向提示词和生成参数，方便您使用相同的Prompt创作自己的作品。
              </p>
            </div>
          </section>

          {/* Categories */}
          <section className="bg-fg-card border border-fg-border rounded-2xl p-8 card-hover animate-fade-in">
            <h2 className="text-2xl font-bold text-fg-text mb-6 flex items-center">
              <span className="w-1 h-6 bg-fg-gold mr-3"></span>
              八大主题分类
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Link href="/category/landscape" className="p-4 bg-fg-card-hover border border-fg-border rounded-xl hover:border-fg-gold transition-colors group text-center category-card-hover">
                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">🏔️</div>
                <h3 className="text-base font-semibold text-fg-text group-hover:text-fg-gold transition-colors">风景</h3>
                <p className="text-xs text-fg-text-secondary">山川湖海</p>
              </Link>
              <Link href="/category/people" className="p-4 bg-fg-card-hover border border-fg-border rounded-xl hover:border-fg-gold transition-colors group text-center category-card-hover">
                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">👤</div>
                <h3 className="text-base font-semibold text-fg-text group-hover:text-fg-gold transition-colors">人物</h3>
                <p className="text-xs text-fg-text-secondary">人像古风</p>
              </Link>
              <Link href="/category/tech" className="p-4 bg-fg-card-hover border border-fg-border rounded-xl hover:border-fg-gold transition-colors group text-center category-card-hover">
                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">🤖</div>
                <h3 className="text-base font-semibold text-fg-text group-hover:text-fg-gold transition-colors">科技</h3>
                <p className="text-xs text-fg-text-secondary">赛博未来</p>
              </Link>
              <Link href="/category/abstract" className="p-4 bg-fg-card-hover border border-fg-border rounded-xl hover:border-fg-gold transition-colors group text-center category-card-hover">
                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">🎨</div>
                <h3 className="text-base font-semibold text-fg-text group-hover:text-fg-gold transition-colors">抽象</h3>
                <p className="text-xs text-fg-text-secondary">几何流光</p>
              </Link>
              <Link href="/category/anime" className="p-4 bg-fg-card-hover border border-fg-border rounded-xl hover:border-fg-gold transition-colors group text-center category-card-hover">
                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">🎭</div>
                <h3 className="text-base font-semibold text-fg-text group-hover:text-fg-gold transition-colors">动漫</h3>
                <p className="text-xs text-fg-text-secondary">二次元</p>
              </Link>
              <Link href="/category/animals" className="p-4 bg-fg-card-hover border border-fg-border rounded-xl hover:border-fg-gold transition-colors group text-center category-card-hover">
                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">🐉</div>
                <h3 className="text-base font-semibold text-fg-text group-hover:text-fg-gold transition-colors">动物</h3>
                <p className="text-xs text-fg-text-secondary">萌宠神兽</p>
              </Link>
              <Link href="/category/minimalist" className="p-4 bg-fg-card-hover border border-fg-border rounded-xl hover:border-fg-gold transition-colors group text-center category-card-hover">
                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">◻️</div>
                <h3 className="text-base font-semibold text-fg-text group-hover:text-fg-gold transition-colors">简约</h3>
                <p className="text-xs text-fg-text-secondary">极简留白</p>
              </Link>
              <Link href="/category/art" className="p-4 bg-fg-card-hover border border-fg-border rounded-xl hover:border-fg-gold transition-colors group text-center category-card-hover">
                <div className="text-4xl mb-2 group-hover:scale-110 transition-transform">🖼️</div>
                <h3 className="text-base font-semibold text-fg-text group-hover:text-fg-gold transition-colors">艺术</h3>
                <p className="text-xs text-fg-text-secondary">油画水墨</p>
              </Link>
            </div>
          </section>

          {/* Prompt Info */}
          <section className="bg-fg-card border border-fg-border rounded-2xl p-8 card-hover animate-fade-in">
            <h2 className="text-2xl font-bold text-fg-text mb-4 flex items-center">
              <span className="w-1 h-6 bg-fg-gold mr-3"></span>
              Prompt 创作
            </h2>
            <div className="text-fg-text-secondary leading-relaxed space-y-4">
              <p>
                每张壁纸详情页都提供了完整的 <strong className="text-fg-gold">Prompt 信息</strong>，包括：
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>正向提示词 (Positive Prompt)</li>
                <li>负向提示词 (Negative Prompt)</li>
                <li>生成模型 (Model)</li>
                <li>生成参数 (Parameters)</li>
              </ul>
              <p>
                您可以使用相同的 Prompt 配合自己的图片进行二次创作，或学习如何写出更好的提示词。
              </p>
            </div>
          </section>

          {/* CTA */}
          <section className="bg-gradient-to-r from-fg-gold/10 to-yellow-500/10 border border-fg-gold/20 rounded-2xl p-8 text-center animate-fade-in">
            <h2 className="text-2xl font-bold text-fg-text mb-4">
              开始探索
            </h2>
            <p className="text-fg-text-secondary mb-6">
              立即开始，发现令你心动的AI壁纸
            </p>
            <Link href="/" className="btn-gold inline-flex items-center gap-2">
              <span>浏览壁纸</span>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </Link>
          </section>
        </div>
      </div>
    </div>
  )
}
