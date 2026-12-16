/**
 * 浮光宇宙 V2 — like / download 的进程内同 IP 简单限速（滑动窗口）。
 *
 * 背景（security review）：like / download 原先没有任何限流，可被匿名脚本无限刷计数。
 * 这里按「同 IP + 动作」在**进程内存**里记时间戳：
 *   - like：60 秒最多 90 次 / IP
 *   - download：60 秒最多 60 次 / IP
 * 阈值远高于正常用户与 QA 用例的点击量（UI 一次喜欢 = 1 次 POST），只拦批量脚本。
 *
 * 为什么放内存、不落盘：
 *   - 只是防刷的尽力而为层，重启清零可接受（投稿的 5 次/分钟硬限流仍持久化在 store 的 rate-limit/ 桶里）；
 *   - 不增加任何磁盘写放大；也避免为每个 IP 新建限流桶文件。
 * 局限（上线清单）：多实例/Serverless 不共享，需要真正分布式限流（网关/WAF/Redis）。
 * 内存在键数量上设有硬上限（MAX_TRACKED_KEYS），并用「过期清理 + 最久未用淘汰」防止伪造 IP 撑爆内存。
 */

export interface MemoryRateLimitOptions {
  limit: number
  windowMs: number
}

export const LIKE_RATE_LIMIT: MemoryRateLimitOptions = { limit: 90, windowMs: 60_000 }
export const DOWNLOAD_RATE_LIMIT: MemoryRateLimitOptions = { limit: 60, windowMs: 60_000 }

/** 最多同时跟踪的 (动作, IP) 键数量；超过后清理过期键，仍超则淘汰最久未使用的键。 */
export const MAX_TRACKED_KEYS = 2048

const buckets = new Map<string, number[]>()

export type MemoryRateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number }

function evict(now: number, keepKey: string): void {
  const windowMs = Math.max(LIKE_RATE_LIMIT.windowMs, DOWNLOAD_RATE_LIMIT.windowMs)
  const cutoff = now - windowMs
  // 先清理已经完全过期的桶（forEach 中删除当前项是 Map 规范允许的）。
  buckets.forEach((timestamps, key) => {
    if (key === keepKey) return
    const last = timestamps.length > 0 ? timestamps[timestamps.length - 1] : 0
    if (last <= cutoff) buckets.delete(key)
  })
  // 仍然超限：按插入顺序（最久未使用在最前）淘汰，绝不淘汰当前键。
  buckets.forEach((_timestamps, key) => {
    if (buckets.size > MAX_TRACKED_KEYS && key !== keepKey) buckets.delete(key)
  })
}

/**
 * 占用一次配额（滑动窗口）。允许 → { allowed: true }；拒绝 → 不记账，返回需等待的秒数。
 * 当前键每次允许后移动到 Map 末尾（最近使用），淘汰时优先淘汰最久未用的键。
 */
export function consumeMemoryRateLimit(
  key: string,
  options: MemoryRateLimitOptions,
  now: number = Date.now(),
): MemoryRateLimitResult {
  const { limit, windowMs } = options
  const cutoff = now - windowMs
  let bucket = buckets.get(key)
  if (bucket) {
    let drop = 0
    while (drop < bucket.length && bucket[drop] <= cutoff) drop += 1
    if (drop > 0) bucket.splice(0, drop)
  } else {
    bucket = []
  }

  if (bucket.length >= limit) {
    const oldest = bucket[0]
    const retryAfterMs = oldest + windowMs - now
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) }
  }

  bucket.push(now)
  // 刷新最近使用顺序。
  buckets.delete(key)
  buckets.set(key, bucket)
  if (buckets.size > MAX_TRACKED_KEYS) evict(now, key)
  return { allowed: true }
}
