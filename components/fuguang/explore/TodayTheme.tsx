import type { DailyEntry } from '@/lib/fuguang/daily'
import { getDailyWorks } from '@/lib/fuguang/daily'

interface TodayThemeProps {
  entry: DailyEntry
  /** true = 今天没有已发布条目，展示的是更早的「最近一期」。 */
  isFallback?: boolean
  /** 首页用 h2（h1 属于 Hero）；/daily/[date] 独立页用 h1。 */
  headingLevel?: 'h1' | 'h2'
  /** 是否显示「往期」入口（/daily 归档页自身不显示）。 */
  showArchiveLink?: boolean
}

/**
 * 「浮光宇宙-今日主题」：今日 12 张原创 9:16 新作。
 * - 有可靠来源时：黄历文字卡 + 1–2 句已核验诗词（逐句署名）。
 * - 无黄历/诗词来源时（2026-12-18 起）：不编造，改由 tracks「今日上新」说明卡交代当日构成
 *   （12 张原创进今日主题；参考二创只入馆藏，不称原创、不进这 12 张。12-18 为 2 张卡：原创 + 人物同场；
 *   12-19 起为 3 张卡：原创 + 手机参考二创 + 电脑参考二创）。
 * 纯展示 Server Component，无客户端状态；卡片链接为真实 /wallpaper/<slug> 地址，无 JS 也可用。
 */
export function TodayTheme({
  entry,
  isFallback = false,
  headingLevel = 'h2',
  showArchiveLink = true,
}: TodayThemeProps) {
  const Heading = headingLevel
  const works = getDailyWorks(entry)
  const calendar = entry.calendar ?? null
  const lines = entry.poem?.verified ? entry.poem.lines : []
  const tracks = entry.tracks ?? []
  const hasBrief = Boolean(calendar) || lines.length > 0
  const dateDot = entry.date.replaceAll('-', '.')

  return (
    <section
      className="section today-theme"
      id="today-theme"
      aria-labelledby="todayThemeTitle"
      data-daily-date={entry.date}
      data-daily-fallback={isFallback ? '1' : '0'}
    >
      <div className="wrap">
        <header className="section-head today-head">
          <div>
            <p className="eyebrow">
              <span>今</span> 今日主题 <i>·</i> TODAY&apos;S THEME
            </p>
            <Heading id="todayThemeTitle" className="today-title">
              浮光宇宙-今日主题：
              <em>{entry.headline}</em>
            </Heading>
          </div>
          <div className="today-head-side">
            {isFallback ? (
              <p className="today-fallback" role="note">
                今天暂无新主题 · 最近一期 <time dateTime={entry.date}>{entry.date}</time>
              </p>
            ) : (
              <p className="today-date-chip">
                <time dateTime={entry.date}>{entry.date}</time> · 12 张原创 9:16 新作
              </p>
            )}
            <p className="today-intro">{entry.intro}</p>
            {showArchiveLink ? (
              <a className="text-link today-archive-link" href="/daily">
                往期主题 <span aria-hidden="true">→</span>
              </a>
            ) : null}
          </div>
        </header>

        {hasBrief ? (
          <div className="today-brief">
            {calendar ? (
              <article className="today-almanac" aria-label="今日黄历">
                <p className="today-almanac-kicker">
                  老黄历 <span aria-hidden="true">/</span> ALMANAC
                </p>
                <p className="today-solar">{calendar.solar}</p>
                <p className="today-lunar">
                  {calendar.lunar} <span aria-hidden="true">·</span> {calendar.ganzhi}
                </p>
                <p className="today-card-text">{calendar.card}</p>
                <details className="today-almanac-more">
                  <summary>展开今日宜 / 忌</summary>
                  <dl className="today-yiji">
                    <div>
                      <dt>宜</dt>
                      <dd>
                        {calendar.yi.map((item) => (
                          <span key={item}>{item}</span>
                        ))}
                      </dd>
                    </div>
                    <div>
                      <dt>忌</dt>
                      <dd>
                        {calendar.ji.map((item) => (
                          <span key={item}>{item}</span>
                        ))}
                      </dd>
                    </div>
                  </dl>
                </details>
                <p className="today-source">黄历来源：{calendar.source}</p>
              </article>
            ) : null}

            {lines.length > 0 ? (
              <article className="today-poem" aria-label="今日诗词">
                <p className="today-almanac-kicker">
                  今日诗词 <span aria-hidden="true">/</span> POEM OF THE DAY
                </p>
                {lines.map((line) => (
                  <figure className="today-poem-line" key={`${line.title}-${line.text}`}>
                    <blockquote>
                      <p>{line.text}</p>
                    </blockquote>
                    <figcaption>
                      <cite>
                        {line.author}《{line.title}》
                      </cite>
                      <span>{line.source}</span>
                    </figcaption>
                  </figure>
                ))}
              </article>
            ) : null}
          </div>
        ) : tracks.length > 0 ? (
          <div className="today-tracks" data-tracks={tracks.length} aria-label="今日上新说明">
            {tracks.map((track) => (
              <article className={`today-track today-track--${track.key}`} key={track.key}>
                <p className="today-almanac-kicker">
                  {track.label} <span aria-hidden="true">/</span> {track.labelEn}
                </p>
                <p className="today-track-count">
                  {track.count}
                  <small>{track.countUnit}</small>
                </p>
                <h3 className="today-track-title">{track.title}</h3>
                <p className="today-track-desc">{track.desc}</p>
                <a className="text-link today-track-link" href={track.href}>
                  {track.linkLabel}{' '}
                  <span aria-hidden="true">{track.href.startsWith('#') ? '↓' : '→'}</span>
                </a>
              </article>
            ))}
          </div>
        ) : null}

        <div className="today-works-head">
          <h3>今日 12 张原创 · 作品归馆藏，主题归今天</h3>
          <p>DESIGNED FOR {dateDot} · 手机 9:16 · 点开看大图与多档下载</p>
        </div>
        <ol className="today-works" id="today-works" aria-label="今日 12 张原创作品">
          {works.map((work, index) => (
            <li key={work.slug}>
              <a
                className="today-work"
                href={`/wallpaper/${encodeURIComponent(work.slug)}`}
                data-open-work={work.slug}
                aria-label={`查看今日作品《${work.title}》`}
              >
                <span className="today-work-media">
                  <img src={work.thumb} alt={work.alt} loading="lazy" decoding="async" />
                  <span className="today-work-no">NO.{String(index + 1).padStart(2, '0')}</span>
                </span>
                <span className="today-work-body">
                  <strong>{work.title}</strong>
                  <small>{work.sub}</small>
                </span>
              </a>
            </li>
          ))}
        </ol>
        {works.length !== 12 ? (
          <p className="today-warn" role="alert">
            提示：本期仅解析到 {works.length} 张作品（应为 12 张），请检查 works.json。
          </p>
        ) : null}
      </div>
    </section>
  )
}
