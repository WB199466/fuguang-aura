/** 浮光宇宙 V2 · 浏览器端小工具（无状态、可单测）。 */

/** 2 位补零（01 / 36）。 */
export function pad2(value: number): string {
  return String(Math.max(0, Math.trunc(value))).padStart(2, '0')
}

/** 是否普通左键点击（无修饰键）——用于「卡片链接默认走 SSR 详情页，普通点击改开弹层」。 */
export function isPlainLeftClick(event: {
  button?: number
  metaKey?: boolean
  ctrlKey?: boolean
  shiftKey?: boolean
  altKey?: boolean
  defaultPrevented?: boolean
}): boolean {
  if (event.defaultPrevented) return false
  if (typeof event.button === 'number' && event.button !== 0) return false
  return !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

/** 是否偏好减少动态效果（SSR 时返回 false）。 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 平滑滚动行为：尊重 prefers-reduced-motion。 */
export function motionBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}

/** 滚动到某个 id 的区块（尊重 html 的 scroll-padding-top 与 reduced motion）。 */
export function scrollToId(id: string): boolean {
  if (typeof document === 'undefined') return false
  const target = document.getElementById(id)
  if (!target) return false
  target.scrollIntoView({ behavior: motionBehavior(), block: 'start' })
  return true
}

/** 输入框里的文本长度（按 Unicode 码点，与服务端 countChars 口径一致）。 */
export function charLength(value: string): number {
  return Array.from(value).length
}

/** 与服务端 validateSubmission 保持一致的邮箱格式校验。 */
const EMAIL_RE =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value)
}

/** 与服务端 isValidHttpLink 保持一致的链接校验：只接受 http/https，不允许空白/控制字符。 */
export function isValidHttpLink(value: string): boolean {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) return false
  if (/\s/.test(value)) return false
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  return Boolean(url.hostname)
}

/** 下载文件名：<slug>-<9x16|16x9>[-<清晰度>].webp（与弹层展示的规格一致）。 */
export function buildDownloadFilename(slug: string, ratio: string, quality?: string): string {
  const base = `${slug}-${ratio.replace(':', 'x')}`
  return quality ? `${base}-${quality}.webp` : `${base}.webp`
}

/** 触发浏览器下载一个 `<a download>`（用于 POST 计数成功后的临时链接触发）。 */
export function triggerAnchorDownload(url: string, filename: string): void {
  if (typeof document === 'undefined') return
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

/** 作者印章字：取称呼首字（按码点）。 */
export function sealChar(author: string): string {
  return Array.from(author.trim())[0] ?? '光'
}
