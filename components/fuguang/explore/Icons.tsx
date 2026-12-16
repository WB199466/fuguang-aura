/**
 * 浮光宇宙 V2 · 内联 SVG 图标（与 Demo 的路径保持一致，纯展示、服务端可渲染）。
 */
import type { SVGProps } from 'react'

type IconProps = Pick<SVGProps<SVGSVGElement>, 'className'> & { size?: number }

function dims(size?: number) {
  return size ? { width: size, height: size } : {}
}

export function MarkIcon({ className = 'fg-mark' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="8.6" fill="none" stroke="currentColor" strokeWidth="1" />
      <ellipse
        cx="16"
        cy="16"
        rx="14"
        ry="5.1"
        fill="none"
        stroke="currentColor"
        strokeWidth=".85"
        transform="rotate(-24 16 16)"
      />
      <circle cx="16" cy="16" r="2.45" fill="#D6281E" />
      <circle cx="27.2" cy="9.15" r="1.2" fill="currentColor" />
      <path
        d="M16 3.2v2.1M16 26.7v2.1M3.2 16h2.1M26.7 16h2.1"
        stroke="currentColor"
        strokeWidth=".8"
        opacity=".7"
      />
    </svg>
  )
}

export function SearchIcon({ className, size }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...dims(size)}
    >
      <circle cx="9" cy="9" r="5.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="m13.4 13.4 3.8 3.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

export function GateIcon({ className, size }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...dims(size)}
    >
      <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.2" />
      <ellipse
        cx="12"
        cy="12"
        rx="10"
        ry="4.3"
        stroke="currentColor"
        strokeWidth="1"
        transform="rotate(-24 12 12)"
      />
      <circle cx="19.2" cy="6.5" r="1.1" fill="currentColor" />
    </svg>
  )
}

export function CloseIcon({ className, size }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...dims(size)}
    >
      <path d="M4 4l12 12M16 4 4 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export function DownloadIcon({ className, size }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...dims(size)}
    >
      <path
        d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 19.5h16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function HeartIcon({ className, size }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...dims(size)}
    >
      <path
        d="M12 20.3S4.4 15.7 2.9 10.9C2.1 8.3 4 5.7 6.7 5.7c1.8 0 3.4 1 4.4 2.5 1-1.5 2.6-2.5 4.4-2.5 2.7 0 4.6 2.6 3.8 5.2C17.6 15.7 12 20.3 12 20.3Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
