'use client'

import { useEffect, type RefObject } from 'react'

/**
 * 瀑布流布局（与 Demo 的 layoutMasonry 同算法）：
 * `.work-grid` 是 `grid-auto-rows: 1px` 的 4/3/2 列网格，每张 `.work-card` 按自身高度
 * 设置 `grid-row-end: span N`，模拟 masonry 效果。卡片本身保持规整的 DOM 顺序。
 *
 * 触发时机：依赖键变化（结果集 / 已显示数量）、网格宽度变化（ResizeObserver）、
 * 窗口 resize、字体加载完成。SSR 阶段不执行，首屏由 CSS 分列兜底。
 */
export function useMasonry(gridRef: RefObject<HTMLDivElement | null>, layoutKey: string) {
  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return

    let frame = 0
    let lastWidth = 0
    let cancelled = false

    const layout = () => {
      const cards = grid.querySelectorAll<HTMLElement>('.work-card')
      if (cards.length === 0) return
      const styles = window.getComputedStyle(grid)
      const gap = Number.parseFloat(styles.getPropertyValue('--gap-y')) || 28
      const rowH = Number.parseFloat(styles.gridAutoRows) || 1
      cards.forEach((card) => {
        card.style.gridRowEnd = 'span 1'
        const height = card.getBoundingClientRect().height
        card.style.gridRowEnd = `span ${Math.max(1, Math.ceil((height + gap) / rowH))}`
      })
      lastWidth = grid.clientWidth
    }

    const schedule = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        layout()
      })
    }

    // 首次布局 + 下一帧再量一次（字体 / 图片解码后的稳定高度）。
    schedule()
    window.requestAnimationFrame(schedule)

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (grid.clientWidth && grid.clientWidth !== lastWidth) schedule()
      })
      observer.observe(grid)
    }
    const onResize = () => schedule()
    window.addEventListener('resize', onResize)

    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) schedule()
      })
    }

    return () => {
      cancelled = true
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      observer?.disconnect()
    }
  }, [gridRef, layoutKey])
}
