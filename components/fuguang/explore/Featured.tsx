'use client'

import { categories, featuredWorks, works } from '@/lib/fuguang/data'
import type { Work } from '@/lib/fuguang/types'
import type { MouseEvent } from 'react'

interface FeaturedProps {
  onOpen: (slug: string) => void
  onOpenSubmit: () => void
}

function categoryName(work: Work): string {
  return categories.find((category) => category.id === work.category)?.name ?? ''
}

function deviceLabel(work: Work): string {
  return work.device === 'phone' ? '手机 · 9:16' : '电脑 · 16:9'
}

/**
 * 01 今日精选：编辑从全部馆藏里挑出的本周门面。
 * 链接指向 SSR 详情页；普通左键点击时由本站拦截并打开详情弹层。
 */
export function Featured({ onOpen, onOpenSubmit }: FeaturedProps) {
  const [lead, ...rest] = featuredWorks
  if (!lead) return null

  const handleOpen = (event: MouseEvent<HTMLAnchorElement>, slug: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return
    }
    event.preventDefault()
    onOpen(slug)
  }

  const renderCard = (work: Work, wide: boolean) => (
    <article className={`feature-card${wide ? ' feature-card--wide' : ''}`} key={work.slug}>
      <a
        className="feature-open"
        href={`/wallpaper/${encodeURIComponent(work.slug)}`}
        data-open-work={work.slug}
        aria-label={`查看${work.device === 'phone' ? '手机' : '电脑'}壁纸《${work.title}》`}
        onClick={(event) => handleOpen(event, work.slug)}
      >
        <figure className="feature-figure">
          <img src={work.thumb} alt={work.alt} loading="lazy" decoding="async" />
          <figcaption className="feature-top">
            {wide && <span className="feature-pill feature-pill--red">编辑首选</span>}
            <span className="feature-pill">{categoryName(work)}</span>
            <span className="feature-pill">{deviceLabel(work)}</span>
          </figcaption>
        </figure>
        <div className="feature-text">
          <p className="feature-cat">
            {categoryName(work)} <span aria-hidden="true">/</span> {work.author}
          </p>
          <h3 className="feature-title">{work.title}</h3>
          <p className="feature-sub">{work.sub}</p>
          <p className="feature-meta">
            <span>适合：{work.device === 'phone' ? '锁屏 / 主屏' : '主屏 / 宽屏'}</span>
            <b>{work.res}</b>
          </p>
        </div>
      </a>
    </article>
  )

  return (
    <section className="section featured" id="featured" aria-labelledby="featuredTitle">
      <div className="wrap">
        <header className="section-head">
          <div>
            <p className="eyebrow">
              <span>01</span> 今日精选 <i>·</i> EDITOR&apos;S PICKS
            </p>
            <h2 id="featuredTitle">
              先看这几张，<em>一眼入坑。</em>
            </h2>
          </div>
          <p className="section-lead">
            编辑从 {works.length} 张里挑出的本周门面。每一张都标了真实设备比例：横着的是电脑壁纸，竖着的是手机壁纸，点开就能看大图和规格。
          </p>
        </header>

        <div className="featured-grid">
          <div className="featured-main">
            {renderCard(lead, true)}
            <div className="editor-note" role="note" aria-label="编辑手记">
              <span className="note-mark" aria-hidden="true">
                “
              </span>
              <p>
                把东方幻想画成一座可进入的城，再留一扇窗给日常的风景。这是「浮光」的全部野心。
              </p>
              <small>— 浮光编辑部 · 本周手记</small>
            </div>
          </div>
          {rest.map((work) => renderCard(work, false))}
        </div>

        <div className="featured-foot">
          <button className="text-link text-link--button" type="button" onClick={onOpenSubmit}>
            也想让你的作品出现在这里？投稿试试 <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </section>
  )
}
