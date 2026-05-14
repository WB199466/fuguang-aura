interface MasonryGridProps {
  children: React.ReactNode
  columns?: {
    sm?: number
    md?: number
    lg?: number
    xl?: number
  }
  type?: 'masonry' | 'grid'
}

export default function MasonryGrid({ 
  children, 
  columns = { sm: 1, md: 2, lg: 3, xl: 4 },
  type = 'masonry'
}: MasonryGridProps) {
  if (type === 'grid') {
    return (
      <div className="grid gap-6"
        style={{
          gridTemplateColumns: `repeat(${columns.sm || 1}, minmax(0, 1fr))`,
        }}
      >
        <style jsx>{`
          @media (min-width: 640px) {
            .masonry-grid {
              grid-template-columns: repeat(${columns.md || 2}, minmax(0, 1fr));
            }
          }
          @media (min-width: 1024px) {
            .masonry-grid {
              grid-template-columns: repeat(${columns.lg || 3}, minmax(0, 1fr));
            }
          }
          @media (min-width: 1280px) {
            .masonry-grid {
              grid-template-columns: repeat(${columns.xl || 4}, minmax(0, 1fr));
            }
          }
        `}</style>
        <div className="masonry-grid">
          {children}
        </div>
      </div>
    )
  }

  // Masonry layout - CSS columns
  return (
    <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-6 space-y-6">
      {children}
    </div>
  )
}

// 手机壁纸 - 瀑布流布局（竖版）
export function PhoneMasonryGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="columns-1 sm:columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
      {children}
    </div>
  )
}

// 电脑壁纸 - 标准网格布局（横版）
export function DesktopGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
      {children}
    </div>
  )
}

// Alternative CSS-only Masonry Grid
export function MasonryGridCSSOnly({ children }: { children: React.ReactNode }) {
  return (
    <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-6 space-y-6">
      {children}
    </div>
  )
}
