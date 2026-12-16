import rawSite from '@/data/fuguang/site.json'
import rawWorks from '@/data/fuguang/works.json'
import type {
  Category,
  CategoryId,
  Collection,
  Color,
  ColorId,
  Device,
  DeviceId,
  SiteData,
  Style,
  StyleId,
  Work,
} from './types'

export const site: SiteData = rawSite as unknown as SiteData
export const works: Work[] = rawWorks as Work[]
export const categories: Category[] = site.categories
export const devices: Device[] = site.devices
export const colors: Color[] = site.colors
export const styles: Style[] = site.styles
export const collections: Collection[] = site.collections

export const categoryMap = Object.fromEntries(categories.map(c => [c.id, c])) as Record<CategoryId, Category>
export const deviceMap = Object.fromEntries(devices.map(d => [d.id, d])) as Record<DeviceId, Device>
export const colorMap = Object.fromEntries(colors.map(c => [c.id, c])) as Record<ColorId, Color>
export const styleMap = Object.fromEntries(styles.map(s => [s.id, s])) as Record<StyleId, Style>
export const workMap = Object.fromEntries(works.map(w => [w.slug, w])) as Record<string, Work>

export function getCategory(id: string): Category | undefined {
  return categoryMap[id as CategoryId]
}

export function getDevice(id: string): Device | undefined {
  return deviceMap[id as DeviceId]
}

export function getWork(slug: string): Work | undefined {
  /* 只认静态馆藏里真实存在的 slug：普通对象会把 constructor / __proto__ / toString
     等原型键当成命中，后续读 work.res 会抛错（/wallpaper/constructor → 500）。 */
  return Object.prototype.hasOwnProperty.call(workMap, slug) ? workMap[slug] : undefined
}

export const featuredWorks: Work[] = site.featured.picks
  .map(slug => workMap[slug])
  .filter((w): w is Work => Boolean(w))

export const CATEGORY_IDS = categories.map(c => c.id)
export const DEVICE_IDS = devices.map(d => d.id)
export const COLOR_IDS = colors.map(c => c.id)
export const STYLE_IDS = styles.map(s => s.id)

export const SORT_OPTIONS = [
  { id: 'hot', label: '人气优先' },
  { id: 'new', label: '最新上架' },
  { id: 'old', label: '最早馆藏' },
] as const

/** yyyy.mm.dd -> comparable number */
export function dateNumber(date: string): number {
  return Number(date.replace(/\./g, '')) || 0
}

export const numberFormatter = new Intl.NumberFormat('en-US')

export function formatCount(n: number): string {
  return numberFormatter.format(n)
}
