import type { DeviceId, Work } from './types'

/**
 * 壁纸清晰度档位（与 public/v2/resolutions 中的高清样张一一对应）。
 * 手机壁纸：1080P / 2K；电脑壁纸：1080P / 2K / 4K。
 * 每个 Work 的 image 即 1080P 基准图；2K / 4K 由构建脚本从其生成并随站点分发。
 */
export type ResolutionKey = '1080p' | '2k' | '4k'

export interface ResolutionOption {
  key: ResolutionKey
  label: string
  width: number
  height: number
  /** 便于展示的像素串，如 1440×2560 */
  res: string
  url: string
}

export const RESOLUTION_SPECS: Record<DeviceId, ReadonlyArray<Omit<ResolutionOption, 'url'>>> = {
  phone: [
    { key: '1080p', label: '1080P', width: 1080, height: 1920, res: '1080×1920' },
    { key: '2k', label: '2K', width: 1440, height: 2560, res: '1440×2560' },
  ],
  desktop: [
    { key: '1080p', label: '1080P', width: 1920, height: 1080, res: '1920×1080' },
    { key: '2k', label: '2K', width: 2560, height: 1440, res: '2560×1440' },
    { key: '4k', label: '4K', width: 3840, height: 2160, res: '3840×2160' },
  ],
}

export function workResolutions(
  work: Pick<Work, 'slug' | 'device' | 'image'>,
): ResolutionOption[] {
  return RESOLUTION_SPECS[work.device].map((spec) => ({
    ...spec,
    url: spec.key === '1080p' ? work.image : `/v2/resolutions/${work.slug}-${spec.key}.webp`,
  }))
}

export function topResolution(work: Pick<Work, 'slug' | 'device' | 'image'>): ResolutionOption {
  const options = workResolutions(work)
  return options[options.length - 1]!
}

export function findResolution(
  work: Pick<Work, 'slug' | 'device' | 'image'>,
  key: string | null | undefined,
): ResolutionOption | undefined {
  if (!key) return undefined
  return workResolutions(work).find((option) => option.key === key)
}
