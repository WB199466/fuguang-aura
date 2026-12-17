import type { Metadata } from 'next'
import { site, works, categories } from '@/lib/fuguang/data'
import { buildGateItems } from '@/lib/fuguang/gate-items'
import GateExperience from '@/components/fuguang/gate/GateExperience'
import './gate.css'

export const metadata: Metadata = {
  title: '星门入口',
  description: '浮光宇宙 · 星门入口：以东方为坐标，向星海借光。拖动四旋臂图片星盘，近观三十六件东方赛博壁纸作品，然后进入宇宙。',
  alternates: { canonical: '/' },
}

/**
 * `/` 星门入口 — 服务端渲染标题 / 副题 / 进入链接（无 JS 也可用），
 * 客户端 <GateExperience> 接管全屏星盘与全部交互。
 */
export default function GatePage() {
  const items = buildGateItems(works, categories)
  return <GateExperience items={items} updated={site.meta.updated} tagline={site.meta.line} />
}
