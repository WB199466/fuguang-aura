'use client'

import { useState, type MouseEvent } from 'react'
import type { ResolutionKey, ResolutionOption } from '@/lib/fuguang/resolutions'
import { ApiError, requestDownload } from '@/lib/fuguang/client/api'
import { buildDownloadFilename, triggerAnchorDownload } from '@/lib/fuguang/client/ui'

interface ResolutionDownloadProps {
  slug: string
  title: string
  ratio: string
  resolutions: ResolutionOption[]
}

/**
 * 独立详情页的清晰度选择 + 下载按钮。
 * 无 JS 时仍是普通 `<a download>`（默认最高档）；有 JS 时走 POST 计数并触发下载。
 */
export function ResolutionDownload({ slug, title, ratio, resolutions }: ResolutionDownloadProps) {
  const [selectedKey, setSelectedKey] = useState<ResolutionKey>(
    resolutions[resolutions.length - 1]?.key ?? '1080p',
  )
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const chosen = resolutions.find((option) => option.key === selectedKey) ?? resolutions[resolutions.length - 1]
  if (!chosen) return null

  const filename = buildDownloadFilename(slug, ratio, chosen.key)

  const handleDownload = async (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setStatus('正在准备下载…')
    try {
      const result = await requestDownload(slug, chosen.key)
      triggerAnchorDownload(result.url, result.filename || filename)
      setStatus(`已开始下载《${title}》${chosen.label}（${chosen.res}）`)
    } catch (err) {
      const message = err instanceof ApiError ? err.message : '请稍后再试。'
      setError(`下载失败：${message}`)
      setStatus('')
    } finally {
      setBusy(false)
    }
  }

  const choose = (key: ResolutionKey) => {
    setSelectedKey(key)
    setError('')
    setStatus('')
  }

  return (
    <>
      <div className="wp-res" role="group" aria-labelledby="wpResLabel">
        <span className="wp-res-label" id="wpResLabel">
          选择清晰度
        </span>
        <div className="wp-res-options">
          {resolutions.map((option) => {
            const active = option.key === chosen.key
            return (
              <button
                key={option.key}
                type="button"
                className={`wp-res-btn${active ? ' is-active' : ''}`}
                data-resolution={option.key}
                aria-pressed={active}
                onClick={() => choose(option.key)}
              >
                <strong>{option.label}</strong>
                <small>
                  {option.width} × {option.height}
                </small>
              </button>
            )
          })}
        </div>
      </div>

      <div className="wp-actions">
        <a
          className="wp-download"
          id="wpDownload"
          href={chosen.url}
          download={filename}
          aria-label={`下载《${title}》 ${chosen.label}（${chosen.res}）`}
          aria-busy={busy || undefined}
          onClick={handleDownload}
        >
          <span className="wp-download-icon" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3v12m0 0 5-5m-5 5-5-5" />
              <path d="M5 19h14" />
            </svg>
          </span>
          <span className="wp-download-text">
            <strong>{busy ? '正在准备下载…' : `下载 ${chosen.label} 壁纸`}</strong>
            <small>
              {chosen.res} · {filename}
            </small>
          </span>
          <span className="wp-download-arrow" aria-hidden="true">
            ↓
          </span>
        </a>
        <a className="wp-return" href="/explore">
          返回壁纸馆
        </a>
      </div>
      <p className={`wp-download-status${error ? ' is-error' : ''}`} id="wpDownloadStatus" role="status" aria-live="polite">
        {error || status}
      </p>
    </>
  )
}
