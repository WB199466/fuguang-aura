import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import {
  categories,
  categoryMap,
  colorMap,
  getWork,
  styleMap,
  works,
} from '@/lib/fuguang/data'
import type { Work } from '@/lib/fuguang/types'
import { topResolution, workResolutions } from '@/lib/fuguang/resolutions'
import { pad2, sealChar } from '@/lib/fuguang/client/ui'
import { MarkIcon } from '@/components/fuguang/explore/Icons'
import { ResolutionDownload } from '@/components/fuguang/explore/ResolutionDownload'
import { JsonLd } from '@/components/fuguang/JsonLd'
import { parseResolution, wallpaperBreadcrumbJsonLd, wallpaperJsonLd } from '@/lib/fuguang/seo'
import '../../explore.css'

interface WallpaperPageProps {
  params: Promise<{ id: string }>
}

const DEVICE_LABEL: Record<Work['device'], string> = {
  phone: '手机壁纸',
  desktop: '电脑壁纸',
}

function workNumber(slug: string): string {
  const index = works.findIndex((work) => work.slug === slug)
  return pad2(index >= 0 ? index + 1 : 0)
}

/** 以作品为锚点，给出同题材优先的 3 张相关馆藏。 */
function relatedWorks(current: Work): Work[] {
  const others = works.filter((work) => work.slug !== current.slug)
  return [...others]
    .sort((a, b) => {
      const sharedA = (a.category === current.category ? 10 : 0) + a.styles.filter((s) => current.styles.includes(s)).length
      const sharedB = (b.category === current.category ? 10 : 0) + b.styles.filter((s) => current.styles.includes(s)).length
      if (sharedA !== sharedB) return sharedB - sharedA
      if (a.device !== b.device) {
        if (a.device === current.device) return -1
        if (b.device === current.device) return 1
      }
      return b.likes - a.likes
    })
    .slice(0, 3)
}

export async function generateMetadata({ params }: WallpaperPageProps): Promise<Metadata> {
  const { id } = await params
  const work = getWork(id)
  if (!work) {
    return { title: '未找到这张壁纸', robots: { index: false, follow: false } }
  }
  const category = categoryMap[work.category]
  const image = {
    url: work.image,
    width: parseResolution(work.res).width,
    height: parseResolution(work.res).height,
    alt: work.alt,
  }
  const title = `${work.title} · 浮光宇宙`
  const description = `${work.title}——${work.sub}。${work.desc} ${work.res} ${category?.name ?? ''}壁纸，作者：${work.author}。`
  return {
    title: `${work.title} · ${DEVICE_LABEL[work.device]}`,
    description,
    alternates: { canonical: `/wallpaper/${work.slug}` },
    openGraph: {
      title,
      description: work.sub,
      type: 'website',
      locale: 'zh_CN',
      siteName: '浮光宇宙',
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: work.sub,
      images: [image],
    },
  }
}

/**
 * `/wallpaper/[id]` — 壁纸详情页（Server Component，无客户端 JS 也能看大图、下载最高档、继续探索）。
 *
 * - 用 `getWork(id)` 定位馆藏；不存在则 `notFound()`（404）。
 * - 大图用 1080P 基准图（非缩略图）；清晰度选择器可切 2K/4K，无 JS 时默认直链下载最高档。
 * - 站内入口保持同一套筛选 URL 契约：/explore?category=... /explore?color=... 等。
 */
export default async function WallpaperPage({ params }: WallpaperPageProps) {
  const { id } = await params
  const work = getWork(id)
  if (!work) notFound()

  const category = categoryMap[work.category]
  const deviceLabel = DEVICE_LABEL[work.device]
  const no = workNumber(work.slug)
  const size = parseResolution(work.res)
  const resolutions = workResolutions(work)
  const topRes = topResolution(work)
  const palette = work.colors.map((id) => colorMap[id]).filter(Boolean)
  const styles = work.styles.map((id) => styleMap[id]).filter(Boolean)
  const related = relatedWorks(work)

  const categoryHref = `/explore?${new URLSearchParams({ category: work.category }).toString()}`
  const deviceHref = `/explore?${new URLSearchParams({ device: work.device }).toString()}`
  const styleHref = styles[0]
    ? `/explore?${new URLSearchParams({ category: work.category, style: styles[0].id, device: work.device }).toString()}`
    : categoryHref

  return (
    <div className="fg-explore wallpaper-page">
      <JsonLd data={wallpaperJsonLd(work)} />
      <JsonLd data={wallpaperBreadcrumbJsonLd(work, category.name)} />
      <a className="skip-link" href="#work-detail">
        跳到作品信息
      </a>

      <header className="site-header is-scrolled wp-header">
        <div className="wrap header-inner">
          <a className="brand" href="/explore" aria-label="浮光宇宙 · 返回壁纸馆">
            <MarkIcon />
            <span className="brand-words">
              <strong>浮光宇宙</strong>
              <small>FUGUANG UNIVERSE</small>
            </span>
          </a>
          <nav className="wp-nav" aria-label="详情页导航">
            <a href="/" className="wp-nav-link">
              星门入口
            </a>
            <a href="/explore" className="wp-nav-back">
              <span aria-hidden="true">←</span> 返回壁纸馆
            </a>
          </nav>
        </div>
      </header>

      <main className="wp-main" id="work-detail">
        <div className="wrap">
          <nav className="wp-crumbs" aria-label="面包屑">
            <a href="/explore">壁纸馆</a>
            <span aria-hidden="true">/</span>
            <a href={categoryHref}>{category.name}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{work.title}</span>
          </nav>

          <article className={`wp-article${work.device === 'desktop' ? ' is-wide' : ''}`}>
            <div className="wp-media">
              <figure className="wp-figure">
                <div className="wp-frame">
                  <img
                    className="wp-image"
                    src={work.image}
                    alt={work.alt}
                    width={size.width}
                    height={size.height}
                    fetchPriority="high"
                    decoding="async"
                  />
                </div>
                <figcaption className="wp-caption">
                  <span>{work.alt}</span>
                  <span className="wp-stamp" aria-hidden="true">
                    馆藏 · {no}
                  </span>
                </figcaption>
              </figure>
              <p className="wp-viewnote">
                <span className="wp-dot" aria-hidden="true"></span>
                以下为 1080P 预览，可下载 1080P / {work.device === 'phone' ? '2K' : '2K / 4K'} 高清档位，按 {work.ratio.replace(':', ' : ')} 真实设备比例呈现
              </p>
            </div>

            <div className="wp-info">
              <p className="eyebrow">
                <span>馆藏 NO. {no}</span>
                <i>·</i>
                {category.en} / {deviceLabel}
              </p>
              <h1 className="wp-title">{work.title}</h1>
              <p className="wp-sub">{work.sub}</p>

              <div className="wp-author">
                <span className="wp-seal" aria-hidden="true">
                  {sealChar(work.author)}
                </span>
                <div className="wp-author-text">
                  <strong>{work.author}</strong>
                  <small>{work.role}</small>
                </div>
                <span className="wp-date">{work.date}</span>
              </div>

              <p className="wp-desc">{work.desc}</p>

              <ul className="wp-tags" aria-label="作品标签">
                {work.tags.map((tag) => (
                  <li key={tag}>#{tag}</li>
                ))}
              </ul>

              <dl className="wp-specs" aria-label="壁纸规格">
                <div>
                  <dt>设备</dt>
                  <dd>
                    <a href={deviceHref}>{deviceLabel}</a>
                  </dd>
                </div>
                <div>
                  <dt>比例</dt>
                  <dd>{work.ratio}</dd>
                </div>
                <div>
                  <dt>分辨率</dt>
                  <dd>
                    {topRes.label} · {topRes.res}
                  </dd>
                </div>
                <div>
                  <dt>格式</dt>
                  <dd>WEBP 高清图</dd>
                </div>
                <div>
                  <dt>题材</dt>
                  <dd>
                    <a href={categoryHref}>{category.name}</a>
                  </dd>
                </div>
                <div>
                  <dt>色系</dt>
                  <dd>
                    {palette.map((color, index) => (
                      <span key={color.id}>
                        {index > 0 ? ' / ' : ''}
                        <a href={`/explore?color=${color.id}`} className="wp-inline-link">
                          <i className="wp-swatch" style={{ background: color.swatch }} aria-hidden="true"></i>
                          {color.name}
                        </a>
                      </span>
                    ))}
                  </dd>
                </div>
                <div>
                  <dt>风格</dt>
                  <dd>{styles.map((style) => style.name).join(' / ')}</dd>
                </div>
                <div>
                  <dt>上架</dt>
                  <dd>{work.date}</dd>
                </div>
              </dl>

              <ResolutionDownload
                slug={work.slug}
                title={work.title}
                ratio={work.ratio}
                resolutions={resolutions}
              />
              <p className="wp-license">下载即表示同意：仅供个人设备壁纸使用，请勿商用、转售或二次分发；作者保留作品权利。</p>

              <div className="wp-explore">
                <p className="wp-explore-label">继续探索</p>
                <div className="wp-explore-links">
                  <a href={categoryHref}>
                    更多「{category.name}」壁纸 <span aria-hidden="true">→</span>
                  </a>
                  {styles[0] ? (
                    <a href={styleHref}>
                      同风格 · {styles[0].name} <span aria-hidden="true">→</span>
                    </a>
                  ) : null}
                  {palette[0] ? (
                    <a href={`/explore?color=${palette[0].id}`}>
                      {palette[0].name}色系壁纸 <span aria-hidden="true">→</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          </article>

          {related.length > 0 ? (
            <section className="wp-related" aria-labelledby="wp-related-title">
              <div className="wp-related-head">
                <h2 id="wp-related-title">
                  同一片光里的<em>其他馆藏</em>
                </h2>
                <a className="text-link" href={`/explore?category=${work.category}`}>
                  查看全部{category.name} <span aria-hidden="true">→</span>
                </a>
              </div>
              <div className="wp-related-grid">
                {related.map((item) => (
                  <a className="wp-related-card" href={`/wallpaper/${item.slug}`} key={item.slug}>
                    <span className="wp-related-media">
                      <img src={item.thumb} alt={item.alt} loading="lazy" decoding="async" />
                      <span className="wp-related-device">
                        {DEVICE_LABEL[item.device]} · {item.ratio}
                      </span>
                    </span>
                    <span className="wp-related-body">
                      <strong>{item.title}</strong>
                      <small>
                        {item.sub} · {item.author}
                      </small>
                    </span>
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          <p className="wp-endnav">
            <a href="/explore" className="text-link">
              ← 回到壁纸馆，继续逛 {works.length} 张馆藏
            </a>
          </p>
        </div>
      </main>

      <footer className="wp-footer">
        <div className="wrap wp-footer-inner">
          <p>
            <strong>浮光宇宙</strong> · 每一屏，都值得一眼惊艳
          </p>
          <nav aria-label="页脚导航">
            <a href="/explore">壁纸馆</a>
            {categories.map((item) => (
              <a key={item.id} href={`/explore?category=${item.id}`}>
                {item.name}
              </a>
            ))}
            <a href="/">星门入口</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
