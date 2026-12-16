'use client'

import type { MouseEvent, ReactNode } from 'react'
import { isPlainLeftClick } from '@/lib/fuguang/client/ui'

interface WorkLinkProps {
  slug: string
  /** 打开详情弹层（普通左键点击时调用）。 */
  onOpen: (slug: string) => void
  className?: string
  ariaLabel?: string
  children: ReactNode
}

/**
 * 指向 SSR 详情页 `/wallpaper/[slug]` 的真实链接：
 * - 普通左键点击：preventDefault 并打开详情弹层（不跳走，保持筛选状态）；
 * - Ctrl / Cmd / Shift / 中键：走浏览器默认行为，在新标签页打开可分享的 SSR 详情页；
 * - 无 JS：链接天然可用。
 */
export function WorkLink({ slug, onOpen, className, ariaLabel, children }: WorkLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainLeftClick(event)) return
    event.preventDefault()
    onOpen(slug)
  }

  return (
    <a
      className={className}
      href={`/wallpaper/${encodeURIComponent(slug)}`}
      aria-label={ariaLabel}
      data-open-work={slug}
      onClick={handleClick}
    >
      {children}
    </a>
  )
}
