'use client'

import type { MouseEvent } from 'react'
import type { CategoryId, DeviceId } from '@/lib/fuguang/types'
import { MarkIcon } from './Icons'

interface SiteFooterProps {
  onQuickDevice: (device: DeviceId) => void
  onQuickCategory: (category: CategoryId) => void
  onOpenSubmit: () => void
  onFocusSearch: () => void
}

const QUICK_CATEGORIES: Array<{ id: CategoryId; name: string }> = [
  { id: 'guofeng', name: '国风幻想' },
  { id: 'landscape', name: '自然风景' },
  { id: 'anime', name: '动漫插画' },
  { id: 'minimal', name: '极简设计' },
  { id: 'city', name: '城市建筑' },
  { id: 'life', name: '动物生活' },
]

/** 页脚：品牌自述 + 三列导航（设备 / 分类快捷筛选、投稿、搜索、回星门、回顶部）。 */
export function SiteFooter({
  onQuickDevice,
  onQuickCategory,
  onOpenSubmit,
  onFocusSearch,
}: SiteFooterProps) {
  const stop = (event: MouseEvent<HTMLAnchorElement>) => event.preventDefault()

  return (
    <footer className="site-footer">
      <div className="wrap footer-main">
        <div className="footer-brand">
          <a className="brand" href="/explore" aria-label="浮光宇宙 · 首页">
            <MarkIcon />
            <span className="brand-words">
              <strong>浮光宇宙</strong>
              <small>FUGUANG UNIVERSE</small>
            </span>
          </a>
          <p>
            以东方为坐标，向星海借光。
            <br />
            一间正在长大的全品类高清壁纸分享馆。
          </p>
          <small className="footer-meta">全品类 · 双规格 · 每周三更新</small>
        </div>

        <nav className="footer-col" aria-label="逛壁纸">
          <h3>逛壁纸</h3>
          <a href="#featured">今日精选</a>
          <a href="#gallery">全部壁纸</a>
          <a href="#ranking">人气榜</a>
          <a href="#collections">专题策展</a>
          <a
            href="#gallery"
            data-quick-device="phone"
            onClick={(event) => {
              stop(event)
              onQuickDevice('phone')
            }}
          >
            手机壁纸 9:16
          </a>
          <a
            href="#gallery"
            data-quick-device="desktop"
            onClick={(event) => {
              stop(event)
              onQuickDevice('desktop')
            }}
          >
            电脑壁纸 16:9
          </a>
        </nav>

        <nav className="footer-col" aria-label="热门分类">
          <h3>热门分类</h3>
          {QUICK_CATEGORIES.map((category) => (
            <a
              key={category.id}
              href="#gallery"
              data-quick-category={category.id}
              onClick={(event) => {
                stop(event)
                onQuickCategory(category.id)
              }}
            >
              {category.name}
            </a>
          ))}
        </nav>

        <nav className="footer-col" aria-label="关于浮光">
          <h3>关于浮光</h3>
          <a href="#about">关于我们</a>
          <a href="/">返回星门</a>
          <button type="button" data-open-submit onClick={onOpenSubmit}>
            投稿壁纸
          </button>
          <a
            href="#gallery"
            data-focus-search
            onClick={(event) => {
              stop(event)
              onFocusSearch()
            }}
          >
            搜索壁纸
          </a>
        </nav>
      </div>

      <div className="wrap footer-base">
        <span>© 2026 浮光宇宙 · FUGUANG UNIVERSE</span>
        <span>全品类高清壁纸馆 · 壁纸为设计样张（含 AI 生成图）</span>
        <a href="#top">回到顶部 ↑</a>
      </div>
    </footer>
  )
}
