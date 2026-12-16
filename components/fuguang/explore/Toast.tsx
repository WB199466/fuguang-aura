'use client'

import { useEffect, useRef } from 'react'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

interface ToastStackProps {
  toasts: ToastItem[]
  onDismiss: (id: number) => void
}

/**
 * 轻提示栈：用 Popover API（manual）放进 top layer，
 * 这样在原生 <dialog> 弹层打开时（下载成功 / 下载失败 / 投稿成功）依然可见。
 */
export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!el.hasAttribute('popover')) el.setAttribute('popover', 'manual')
    const hasToasts = toasts.length > 0
    try {
      if (hasToasts && typeof el.showPopover === 'function') {
        if (!el.matches(':popover-open')) el.showPopover()
      } else if (!hasToasts && typeof el.hidePopover === 'function') {
        if (el.matches(':popover-open')) el.hidePopover()
      }
    } catch {
      /* 旧浏览器不支持 popover 时退回普通 fixed 定位 */
    }
  }, [toasts.length])

  useEffect(
    () => () => {
      const el = ref.current
      try {
        if (el && typeof el.hidePopover === 'function' && el.matches(':popover-open')) el.hidePopover()
      } catch {
        /* noop */
      }
    },
    [],
  )

  return (
    <div className="fg-toast-region" ref={ref} aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`fg-toast fg-toast--${toast.tone}`}
          role={toast.tone === 'error' ? 'alert' : 'status'}
          data-toast-tone={toast.tone}
        >
          <span className="fg-toast-dot" aria-hidden="true" />
          <span className="fg-toast-text">{toast.message}</span>
          <button
            type="button"
            className="fg-toast-close"
            aria-label="关闭提示"
            onClick={() => onDismiss(toast.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
