import type { Metadata } from 'next'
import { parseExploreSearchParams } from '@/lib/fuguang/client/filter'
import { ExploreApp } from '@/components/fuguang/explore/ExploreApp'
import { getLatestDaily } from '@/lib/fuguang/daily'
import { works } from '@/lib/fuguang/data'
import '../explore.css'

export const metadata: Metadata = {
  title: '探索壁纸',
  description:
    `浮光宇宙壁纸馆：${works.length} 张东方赛博壁纸，手机 9:16 与电脑 16:9 双规格。按题材、色系、风格与关键词筛选，遇见刚好想要的那一张。`,
  // 筛选条件走的都是查询串：统一 canonical 到 /explore，避免同一批作品被重复收录。
  alternates: { canonical: '/explore' },
}

interface ExplorePageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

/**
 * `/explore` — 浮光宇宙壁纸馆首页（Server Component 外壳 + 客户端交互岛）。
 *
 * 首帧由服务端按 URL 查询参数归一化筛选状态并直接渲染完整内容（Hero、精选、
 * 分类、12 张初始画廊、榜单、专题、关于、页脚、两个原生 dialog ），
 * 之后由 <ExploreApp> 接管筛选 / 搜索 / 排序 / URL 同步 / 详情弹层 / 投稿 / 喜欢。
 */
export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const resolvedSearchParams = (await searchParams) ?? {}
  const initialFilter = parseExploreSearchParams(resolvedSearchParams)
  const latestDaily = getLatestDaily()
  return <ExploreApp initialFilter={initialFilter} today={latestDaily ?? null} />
}
