import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TodayTheme } from '@/components/fuguang/explore/TodayTheme'
import { dailyEntries, getDaily } from '@/lib/fuguang/daily'
import '../../explore.css'

interface DailyDatePageProps {
  params: Promise<{ date: string }>
}

/** 只为 approved 的日期生成静态页；其余日期 404（不动态渲染 draft）。 */
export const dynamicParams = false

export function generateStaticParams() {
  return dailyEntries.map((entry) => ({ date: entry.date }))
}

export async function generateMetadata({ params }: DailyDatePageProps): Promise<Metadata> {
  const { date } = await params
  const entry = getDaily(date)
  if (!entry) return {}
  return {
    title: `浮光宇宙-今日主题 · ${entry.headline}（${entry.date}）`,
    description: entry.intro,
    alternates: { canonical: `/daily/${entry.date}` },
    openGraph: {
      title: `浮光宇宙-今日主题 · ${entry.headline}`,
      description: entry.intro,
      url: `/daily/${entry.date}`,
      type: 'article',
    },
  }
}

/**
 * `/daily/[date]` — 某一期「浮光宇宙-今日主题」的独立可分享页。
 * 仅 approved 条目可访问；日期不存在（或仍为 draft）→ 404。
 */
export default async function DailyDatePage({ params }: DailyDatePageProps) {
  const { date } = await params
  const entry = getDaily(date)
  if (!entry) notFound()

  const index = dailyEntries.findIndex((item) => item.date === entry.date)
  const newer = index > 0 ? dailyEntries[index - 1] : undefined
  const older = index >= 0 && index < dailyEntries.length - 1 ? dailyEntries[index + 1] : undefined

  return (
    <div className="fg-explore daily-page">
      <a className="skip-link" href="#today-theme">
        跳到今日主题
      </a>
      <header className="site-header is-scrolled wp-header">
        <div className="wrap header-inner">
          <a className="brand" href="/explore" aria-label="浮光宇宙 · 返回壁纸馆">
            <span className="brand-words">
              <strong>浮光宇宙</strong>
              <small>FUGUANG UNIVERSE</small>
            </span>
          </a>
          <nav className="wp-nav" aria-label="每日主题页导航">
            <a href="/" className="wp-nav-link">
              星门入口
            </a>
            <a href="/explore" className="wp-nav-link">
              壁纸馆
            </a>
            <a href="/daily" className="wp-nav-back">
              往期主题
            </a>
          </nav>
        </div>
      </header>

      <main className="daily-main">
        <div className="wrap daily-crumbs-wrap">
          <nav className="wp-crumbs" aria-label="面包屑">
            <a href="/explore">壁纸馆</a>
            <span aria-hidden="true">/</span>
            <a href="/daily">每日主题</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{entry.date}</span>
          </nav>
        </div>

        <TodayTheme entry={entry} headingLevel="h1" showArchiveLink={false} />

        <div className="wrap daily-pager">
          <a className="btn-line" href="/daily">
            <span aria-hidden="true">←</span> 全部往期
          </a>
          <div className="daily-pager-links">
            {older ? (
              <a className="text-link" href={`/daily/${encodeURIComponent(older.date)}`}>
                更早一期 · {older.date}
              </a>
            ) : null}
            {newer ? (
              <a className="text-link" href={`/daily/${encodeURIComponent(newer.date)}`}>
                更新一期 · {newer.date} <span aria-hidden="true">→</span>
              </a>
            ) : null}
          </div>
        </div>
      </main>

      <footer className="wp-footer">
        <div className="wrap wp-footer-inner">
          <p>
            <strong>浮光宇宙</strong> · 每一屏，都值得一眼惊艳
          </p>
          <nav aria-label="页脚导航">
            <a href="/explore">壁纸馆</a>
            <a href="/daily">每日主题</a>
            <a href="/">星门入口</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
