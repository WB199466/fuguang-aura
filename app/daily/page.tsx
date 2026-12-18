import type { Metadata } from 'next'
import { dailyEntries, getDailyWorks } from '@/lib/fuguang/daily'
import { works } from '@/lib/fuguang/data'
import '../explore.css'

export const metadata: Metadata = {
  title: '每日主题 · 往期',
  description:
    '浮光宇宙-今日主题往期归档：每天 12 张 9:16 原创主题新作，按日期归档。作品归馆藏，主题归今天。',
  alternates: { canonical: '/daily' },
}

/**
 * `/daily` — 「浮光宇宙-今日主题」往期归档。
 * 只列 approved 的 daily 条目（draft / demo 永不出现）。尚无已发布条目时给空态，不伪造内容。
 */
export default function DailyArchivePage() {
  return (
    <div className="fg-explore daily-page">
      <a className="skip-link" href="#daily-list">
        跳到往期列表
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
          </nav>
        </div>
      </header>

      <main className="daily-main" id="daily-list">
        <div className="wrap">
          <p className="eyebrow">
            <span>往</span> 每日主题 <i>·</i> DAILY THEME ARCHIVE
          </p>
          <h1 className="daily-h1">
            浮光宇宙-今日主题 <em>往期</em>
          </h1>
          <p className="daily-lead">
            每天 12 张 9:16 原创主题新作，按日期归档。作品归馆藏，主题归今天。
          </p>

          {dailyEntries.length === 0 ? (
            <div className="daily-empty" data-daily-empty="1">
              <p className="daily-empty-title">今日主题尚未发布</p>
              <p>
                每日主题经确认后才会出现在这里；在那之前，先去壁纸馆逛逛 {''}
                <a className="text-link" href="/explore">
                  {works.length} 张馆藏
                </a>
                。
              </p>
              <a className="btn-line" href="/explore">
                去壁纸馆 <span aria-hidden="true">→</span>
              </a>
            </div>
          ) : (
            <ol className="daily-list" aria-label="往期每日主题">
              {dailyEntries.map((entry) => {
                const thumbs = getDailyWorks(entry).slice(0, 4)
                return (
                  <li key={entry.date}>
                    <a className="daily-item" href={`/daily/${encodeURIComponent(entry.date)}`}>
                      <div className="daily-item-when">
                        <time dateTime={entry.date}>{entry.date}</time>
                        <span>12 张 · 9:16</span>
                      </div>
                      <div className="daily-item-text">
                        <h2>{entry.headline}</h2>
                        <p>{entry.intro}</p>
                      </div>
                      <div className="daily-item-thumbs" aria-hidden="true">
                        {thumbs.map((work) => (
                          <img
                            key={work.slug}
                            src={work.thumb}
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        ))}
                      </div>
                      <span className="daily-item-go" aria-hidden="true">
                        →
                      </span>
                    </a>
                  </li>
                )
              })}
            </ol>
          )}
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
