/**
 * 原生 <dialog> 的焦点圈定（Tab / Shift+Tab 循环）。
 *
 * Chrome 的 showModal() 会把背景变为 inert，但 Tab 走到弹层最后一个可聚焦元素后
 * 会离开页面进入浏览器 UI，再回到文档开头——对键盘用户来说焦点跑出了弹层。
 * 这里在弹层 keydown 时把 Tab 的边界首尾相接，保证焦点始终留在弹层内。
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

interface TabLikeEvent {
  key: string
  shiftKey: boolean
  preventDefault: () => void
}

function visibleFocusables(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false
    if (el.closest('[hidden], [aria-hidden="true"]')) return false
    if (el.tabIndex < 0) return false
    /* 弹层内 display:none / visibility:hidden / 零尺寸的节点不参与循环。 */
    const style = window.getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') return false
    return el.getClientRects().length > 0
  })
}

/**
 * 处理 Tab 键：在边界（最后一个元素向前 Tab、第一个元素向后 Shift+Tab，
 * 或当前焦点不在弹层内）时手动回绕。返回 true 表示事件已被处理。
 */
export function trapTabKey(dialog: HTMLElement | null, event: TabLikeEvent): boolean {
  if (!dialog || event.key !== 'Tab') return false
  const items = visibleFocusables(dialog)
  if (items.length === 0) {
    event.preventDefault()
    return true
  }
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const inside = !!active && dialog.contains(active)
  if (event.shiftKey) {
    if (!inside || active === first) {
      event.preventDefault()
      last.focus()
    }
  } else if (!inside || active === last) {
    event.preventDefault()
    first.focus()
  }
  return true
}
