'use client'

import { collections, getWork } from '@/lib/fuguang/data'
import { COLLECTION_COUNTS } from '@/lib/fuguang/client/filter'
import type { Collection } from '@/lib/fuguang/types'

interface CollectionsProps {
  onCollection: (collection: Collection) => void
}

/** 05 专题策展：按颜色 / 题材打包的片单，点开即把壁纸库切到对应筛选并滚动过去。 */
export function Collections({ onCollection }: CollectionsProps) {
  return (
    <section className="section collections" id="collections" aria-labelledby="collectionsTitle">
      <div className="wrap">
        <header className="section-head">
          <div>
            <p className="eyebrow">
              <span>05</span> 专题策展 <i>·</i> CURATED SETS
            </p>
            <h2 id="collectionsTitle">
              不想一张张翻？<em>从一个专题开始。</em>
            </h2>
          </div>
          <p className="section-lead">
            按一种颜色、一个题材或一种时刻打包的壁纸片单。点开专题，会自动把下方壁纸库切到对应的一组作品——再慢慢挑。
          </p>
        </header>

        <div className="collection-grid" id="collectionGrid">
          {collections.map((collection, index) => {
            const covers = collection.cover.map((slug) => getWork(slug)).filter(Boolean)
            const count = COLLECTION_COUNTS[collection.id] ?? 0
            return (
              <article className="collection-card" key={collection.id}>
                <div className="collection-art">
                  {covers.map((work, coverIndex) =>
                    work ? (
                      <img
                        key={work.slug}
                        className={coverIndex === 0 ? 'main' : undefined}
                        src={work.thumb}
                        alt={work.title}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : null,
                  )}
                </div>
                <div className="collection-body">
                  <span className="collection-set">
                    SET {String(index + 1).padStart(2, '0')} · {collection.en}
                  </span>
                  <h3 className="collection-title">{collection.title}</h3>
                  <p className="collection-desc">{collection.desc}</p>
                  <button
                    className="collection-btn"
                    type="button"
                    data-collection={collection.id}
                    aria-label={`打开专题：${collection.title}`}
                    onClick={() => onCollection(collection)}
                  >
                    <span>打开这个专题</span>
                    <em>{count} 张</em>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
