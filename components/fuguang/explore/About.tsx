'use client'

import { works } from '@/lib/fuguang/data'

interface AboutProps {
  onOpenSubmit: () => void
}

const ABOUT_POINTS: Array<{ title: string; body: string }> = [
  {
    title: '全品类，不偏科',
    body: '从国风幻想、自然风景到极简设计、动物生活，八大题材各有位置。今天想治愈，明天想燃一点，都由你说了算。',
  },
  {
    title: '只做两种刚需规格',
    body: '手机壁纸 9:16 · 1080×1920，电脑壁纸 16:9 · 1920×1080。不拿花哨比例充数，下载即用。',
  },
  {
    title: '多维筛选，快速抵达',
    body: `设备 × 题材 × 色系 × 风格 × 关键词，五条线索交叉，${works.length} 张里也能三秒找到你要的那一张。`,
  },
  {
    title: '编辑精选，持续更新',
    body: '每一期由编辑挑选并标注适合的屏幕；每周三上新的节奏，让这面墙常看常新。',
  },
]

/** 06 关于浮光：品牌自述 + 四条承诺 + 投稿入口 + 返回星门。 */
export function About({ onOpenSubmit }: AboutProps) {
  return (
    <section className="section about" id="about" aria-labelledby="aboutTitle">
      <div className="wrap about-grid">
        <div className="about-copy">
          <p className="eyebrow">
            <span>06</span> 关于浮光 <i>·</i> ABOUT
          </p>
          <h2 id="aboutTitle">
            一面全品类的墙，
            <br />
            <span className="gold">一扇随时可换的窗。</span>
          </h2>
          <p>
            「浮光」是一间建在东方审美与现代屏幕之间的壁纸分享馆。我们既收藏宫阙、神兽与飞天，也收藏雪山、玄猫、天空列车、一碗热面，和一张只画了红日的留白。
          </p>
          <p>
            我们只做两件事：把真正好看的作品选出来；让你按屏幕、按题材、按色彩、按风格，更快找到刚好对味的那一张。
          </p>
          <div className="about-actions">
            <button className="btn-solid" type="button" data-open-submit onClick={onOpenSubmit}>
              投稿你的壁纸 <span aria-hidden="true">→</span>
            </button>
            <a className="text-link" href="/">
              回星门，再看一眼银河 <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
        <ol className="about-points">
          {ABOUT_POINTS.map((point, index) => (
            <li key={point.title}>
              <span className="about-num">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h3>{point.title}</h3>
                <p>{point.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
