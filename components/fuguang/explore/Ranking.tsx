'use client'

import { useState } from 'react'
import { categoryMap, deviceMap, formatCount } from '@/lib/fuguang/data'
import {
  RANK_LIMIT,
  getRankedWorks,
  likeCountOf,
  type DeviceFilter,
  type LikeCounts,
} from '@/lib/fuguang/client/filter'
import { WorkLink } from './WorkLink'
import { HeartIcon } from './Icons'

interface RankingProps {
  counts: LikeCounts
  onOpen: (slug: string) => void
}

const RANK_TABS: Array<{ id: DeviceFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'phone', label: '手机' },
  { id: 'desktop', label: '电脑' },
]

/** 04 人气榜：按实时喜欢数排序（全部 / 手机 / 电脑切换），取前 6。 */
export function Ranking({ counts, onOpen }: RankingProps) {
  const [rankDevice, setRankDevice] = useState<DeviceFilter>('all')
  const list = getRankedWorks(rankDevice, counts, RANK_LIMIT)

  return (
    <section className="ranking" id="ranking" aria-labelledby="rankingTitle">
      <div className="wrap ranking-grid">
        <div className="ranking-copy">
          <p className="eyebrow">
            <span>04</span> 人气榜 <i>·</i> MOST LOVED
          </p>
          <h2 id="rankingTitle">
            此刻，
            <br />
            大家在<span className="gold">点亮</span>什么？
          </h2>
          <p>
            每颗心，都是一次「就把这张留在屏幕上」。榜单按人气实时排序，切换「全部 / 手机 / 电脑」看看不同屏幕的偏爱。
          </p>
          <div className="rank-tabs" id="rankTabs" role="group" aria-label="人气榜设备筛选">
            {RANK_TABS.map((tab) => {
              const active = rankDevice === tab.id
              return (
                <button
                  key={tab.id}
                  className={`chip${active ? ' is-active' : ''}`}
                  type="button"
                  data-rank-device={tab.id}
                  aria-pressed={active}
                  onClick={() => setRankDevice(tab.id)}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
          <a className="text-link" href="#gallery">
            把整座壁纸库逛一遍 <span aria-hidden="true">→</span>
          </a>
        </div>

        <ol className="rank-list" id="rankList" aria-live="polite">
          {list.map((work, index) => {
            const likes = likeCountOf(work, counts)
            const cat = categoryMap[work.category]
            const dev = deviceMap[work.device]
            return (
              <li className="rank-item" key={work.slug}>
                <WorkLink
                  slug={work.slug}
                  onOpen={onOpen}
                  className="rank-row"
                  ariaLabel={`人气第 ${index + 1} 名：${work.title}，${formatCount(likes)} 人喜欢`}
                >
                  <span className="rank-no" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="rank-thumb">
                    <img src={work.thumb} alt={work.alt} loading="lazy" decoding="async" />
                  </span>
                  <span className="rank-info">
                    <span className="rank-title">{work.title}</span>
                    <span className="rank-sub">
                      {cat ? cat.name : ''} · {dev ? dev.name : ''} · {work.ratio}
                    </span>
                  </span>
                  <span className="rank-likes">
                    <HeartIcon />
                    {formatCount(likes)}
                  </span>
                </WorkLink>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
