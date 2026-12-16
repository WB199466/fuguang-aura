'use client'

import { categories, getWork } from '@/lib/fuguang/data'
import { CATEGORY_COUNTS } from '@/lib/fuguang/client/filter'
import type { CategoryId } from '@/lib/fuguang/types'

interface CategoriesProps {
  onCategory: (category: CategoryId) => void
}

/** 02 壁纸分类：八张题材卡，点击后筛到该题材并滚动到壁纸库。 */
export function Categories({ onCategory }: CategoriesProps) {
  return (
    <section className="section categories" id="categories" aria-labelledby="categoriesTitle">
      <div className="wrap">
        <header className="section-head">
          <div>
            <p className="eyebrow">
              <span>02</span> 壁纸分类 <i>·</i> BROWSE BY MOOD
            </p>
            <h2 id="categoriesTitle">
              八大品类，<em>装下所有换屏心情。</em>
            </h2>
          </div>
          <p className="section-lead">
            想做减法看极简，想被治愈看自然与萌宠，想燃一点就进国风与科幻。点一个分类，直接进入筛好的壁纸库；进去后还能按色系、风格继续细挑。
          </p>
        </header>

        <div className="category-grid" id="categoryGrid">
          {categories.map((category) => {
            const cover = getWork(category.cover)
            const count = CATEGORY_COUNTS[category.id] ?? 0
            return (
              <button
                className="cat-card"
                type="button"
                key={category.id}
                data-category-card={category.id}
                aria-label={`进入${category.name}分类，共 ${count} 张壁纸`}
                onClick={() => onCategory(category.id)}
              >
                {cover && (
                  <img
                    src={cover.thumb}
                    alt={`${category.name}分类封面`}
                    loading="lazy"
                    decoding="async"
                  />
                )}
                <span className="cat-top">
                  <span>{category.en}</span>
                  <span className="cat-count">{String(count).padStart(2, '0')} 张</span>
                </span>
                <span className="cat-glyph" aria-hidden="true">
                  {category.glyph}
                </span>
                <span className="cat-content">
                  <span className="cat-en">{category.en}</span>
                  <span className="cat-name">{category.name}</span>
                  <span className="cat-desc">{category.desc}</span>
                  <span className="cat-go">
                    <span>进入分类</span>
                    <i aria-hidden="true">→</i>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
