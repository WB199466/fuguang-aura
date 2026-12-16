export type DeviceId = 'phone' | 'desktop'

export type CategoryId =
  | 'guofeng'
  | 'landscape'
  | 'city'
  | 'anime'
  | 'people'
  | 'minimal'
  | 'scifi'
  | 'life'

export type ColorId =
  | 'red'
  | 'gold'
  | 'cyan'
  | 'blue'
  | 'green'
  | 'white'
  | 'dark'

export type StyleId =
  | 'guofeng'
  | 'photo'
  | 'cg'
  | 'anime'
  | 'portrait'
  | 'minimal'

export type SortId = 'hot' | 'new' | 'old'

export interface Work {
  slug: string
  title: string
  sub: string
  category: CategoryId
  device: DeviceId
  ratio: '9:16' | '16:9'
  res: string
  /** 种子人气，真实计数 = likes + 本地访客喜欢增量（由服务端合并） */
  likes: number
  author: string
  role: string
  date: string
  desc: string
  tags: string[]
  colors: ColorId[]
  styles: StyleId[]
  alt: string
  image: string
  thumb: string
  legacy: boolean
  featured: boolean
}

export interface Category {
  id: CategoryId
  name: string
  en: string
  glyph: string
  desc: string
  cover: string
}

export interface Device {
  id: DeviceId
  name: string
  glyph: string
  en: string
  ratio: '9:16' | '16:9'
  res: string
  line: string
  desc: string
}

export interface Color {
  id: ColorId
  name: string
  swatch: string
}

export interface Style {
  id: StyleId
  name: string
}

export interface Collection {
  id: string
  en: string
  title: string
  desc: string
  filter: {
    color?: ColorId
    category?: CategoryId
  }
  cover: string[]
}

export interface SiteMeta {
  name: string
  tagline: string
  line: string
  archived: number
  updated: string
  version: string
}

export interface SiteData {
  meta: SiteMeta
  categories: Category[]
  devices: Device[]
  colors: Color[]
  styles: Style[]
  collections: Collection[]
  featured: {
    main: string
    picks: string[]
    heroDesktop: string
    heroPhone: string
  }
}

export interface GalleryFilterState {
  device: DeviceId | 'all'
  category: CategoryId | 'all'
  color: ColorId | 'all'
  style: StyleId | 'all'
  query: string
  sort: SortId
  visible: number
}

