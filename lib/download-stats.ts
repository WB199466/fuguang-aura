// 下载量统计 - localStorage 存储方案
// SSR 兼容：typeof window !== 'undefined' 判断

export interface DownloadStats {
  count: number
  lastDownloadAt: string
}

const STORAGE_KEY = 'fuguang-download-stats'

// 获取存储数据
function getStats(): Record<string, DownloadStats> {
  if (typeof window === 'undefined') return {}
  try {
    const data = localStorage.getItem(STORAGE_KEY)
    return data ? JSON.parse(data) : {}
  } catch {
    return {}
  }
}

// 保存存储数据
function saveStats(stats: Record<string, DownloadStats>): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats))
  } catch {
    console.warn('localStorage 存储已满，无法保存下载统计')
  }
}

/**
 * 下载+1，返回新计数
 */
export function incrementDownload(wallpaperId: string): number {
  const stats = getStats()
  const current = stats[wallpaperId] || { count: 0, lastDownloadAt: '' }
  const newCount = current.count + 1
  stats[wallpaperId] = {
    count: newCount,
    lastDownloadAt: new Date().toISOString()
  }
  saveStats(stats)
  return newCount
}

/**
 * 获取下载次数
 */
export function getDownloadCount(wallpaperId: string): number {
  const stats = getStats()
  return stats[wallpaperId]?.count || 0
}

/**
 * 获取下载量排行
 */
export function getTopDownloaded(limit: number): Array<{ id: string, count: number }> {
  const stats = getStats()
  return Object.entries(stats)
    .map(([id, data]) => ({ id, count: data.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

/**
 * 获取全部统计
 */
export function getAllDownloadStats(): Record<string, DownloadStats> {
  return getStats()
}
