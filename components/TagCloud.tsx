'use client'

import Link from 'next/link'
import { getAllTags } from '@/lib/data'

export default function TagCloud() {
  const allTags = getAllTags()
  const topTags = allTags.slice(0, 15)

  return (
    <div className="card-base p-3">
      <h3 className="text-lg font-semibold text-fg-text mb-3 flex items-center">
        <span className="mr-2">🏷️</span>
        热门标签
      </h3>
      <div className="tag-cloud flex flex-wrap gap-2">
        {topTags.map((item, index) => (
          <Link
            key={item.tag}
            href={`/search?q=${encodeURIComponent(item.tag)}`}
            className={`tag-item ${index < 3 ? 'tag-hot' : ''}`}
            style={{
              fontSize: index < 3 ? '0.95rem' : index < 7 ? '0.875rem' : '0.8rem'
            }}
          >
            {item.tag}
          </Link>
        ))}
      </div>
    </div>
  )
}
