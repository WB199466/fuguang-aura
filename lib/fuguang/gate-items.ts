/* =========================================================
   浮光宇宙 · 星门数据映射
   把 36 件作品映射成星盘所需的星粒元数据（只读，不修改 works）。
   ========================================================= */

import { categories as allCategories, works as allWorks } from './data'
import type { GateItem } from './gate-types'
import type { Category, CategoryId, Work } from './types'

export function buildGateItems(works: readonly Work[], categories: readonly Category[]): GateItem[] {
  const catMap = new Map<CategoryId, Category>(categories.map(c => [c.id, c]))
  return works.map(w => {
    const cat = catMap.get(w.category)
    const categoryName = cat ? cat.name : w.category
    const isDesktop = w.device === 'desktop'
    return {
      slug: w.slug,
      title: w.title,
      author: w.author,
      role: w.role,
      category: w.category,
      categoryName,
      orientation: isDesktop ? 'landscape' : 'portrait',
      device: w.device || 'phone',
      weight: w.legacy ? 0.58 : 1.15,
      // 星门一次载入 36 张 256px 轻量图；星门外的列表仍使用完整缩略图。
      thumb: `/v2/gate-thumbs/${w.slug}.webp`,
      kind: '星粒 · ' + categoryName,
      meta: (w.author || '浮光') + ' / ' + categoryName + ' · ' + (isDesktop ? '电脑 16:9' : '手机 9:16'),
    }
  })
}

/** 服务端生成、传给 <GateExperience items> 的 36 枚星粒清单（顺序与 works 一致） */
export const gateItems: GateItem[] = buildGateItems(allWorks, allCategories)
