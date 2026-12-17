import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: '页面走丢了',
  robots: { index: false, follow: false },
}

export default function NotFound() {
  return (
    <main
      id="main"
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '48px 24px',
        textAlign: 'center',
        color: 'var(--ivory)',
        background:
          'radial-gradient(60% 55% at 50% 35%, rgba(120,20,18,.45), transparent 70%), var(--ink-0)',
      }}
    >
      <div>
        <p
          style={{
            margin: 0,
            color: 'var(--gold-300)',
            fontSize: 12,
            letterSpacing: '.26em',
            textTransform: 'uppercase',
          }}
        >
          404 · Lost in the stars
        </p>
        <h1
          style={{
            margin: '18px 0 12px',
            fontFamily: 'var(--serif)',
            fontWeight: 700,
            fontSize: 'clamp(42px, 7vw, 88px)',
            lineHeight: 1.1,
          }}
        >
          这一页，飘到星海之外了
        </h1>
        <p style={{ margin: '0 0 28px', color: 'var(--muted)' }}>你要找的页面不存在，或者已经被收进了另一幅星图。</p>
        <Link
          href="/explore"
          style={{
            display: 'inline-block',
            padding: '12px 24px',
            background: 'var(--red-600)',
            color: '#FFF4E4',
            fontWeight: 600,
          }}
        >
          回到壁纸库 →
        </Link>
      </div>
    </main>
  )
}
