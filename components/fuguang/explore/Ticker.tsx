'use client'

import { Fragment } from 'react'
import { categories, devices } from '@/lib/fuguang/data'
import type { CategoryId, DeviceId } from '@/lib/fuguang/types'
import { TOTAL_WORKS } from '@/lib/fuguang/client/filter'

type TickerItem =
  | { kind: 'category'; key: string; label: string; value: CategoryId }
  | { kind: 'device'; key: string; label: string; value: DeviceId }
  | { kind: 'all'; key: string; label: string }

const TICKER_ITEMS: TickerItem[] = [
  ...categories.map((category) => ({
    kind: 'category' as const,
    key: `category-${category.id}`,
    label: category.name,
    value: category.id,
  })),
  ...devices.map((device) => ({
    kind: 'device' as const,
    key: `device-${device.id}`,
    label: `${device.name.replace('壁纸', '')} ${device.ratio}`,
    value: device.id,
  })),
  { kind: 'all' as const, key: 'all', label: `${TOTAL_WORKS} 张精选壁纸` },
]

interface TickerProps {
  /** 点击品类：重置筛选只留该分类并滚到壁纸库。 */
  onCategory: (category: CategoryId) => void
  /** 点击设备：重置筛选只留该设备并滚到壁纸库。 */
  onDevice: (device: DeviceId) => void
  /** 点击“36 张精选壁纸”：清空筛选并滚到壁纸库。 */
  onAll: () => void
}

/**
 * 品类跑马灯：两段相同内容实现无缝循环；第一段是可点击按钮，第二段是 aria-hidden 的视觉副本。
 * 悬停 / 键盘聚焦时暂停滚动；减少动态效果时由 CSS 关掉动画。
 */
export function Ticker({ onCategory, onDevice, onAll }: TickerProps) {
  const handleItem = (item: TickerItem) => {
    if (item.kind === 'category') onCategory(item.value)
    else if (item.kind === 'device') onDevice(item.value)
    else onAll()
  }

  return (
    <nav className="ticker" aria-label="快捷分类导航">
      <div className="ticker-track">
        {[0, 1].map((group) => (
          <div
            className="ticker-group"
            key={group}
            aria-hidden={group === 1 ? 'true' : undefined}
          >
            {TICKER_ITEMS.map((item, index) => (
              <Fragment key={`${group}-${index}`}>
                <button
                  type="button"
                  data-ticker-kind={item.kind}
                  data-ticker-value={item.kind === 'all' ? undefined : item.value}
                  tabIndex={group === 1 ? -1 : undefined}
                  onClick={() => handleItem(item)}
                >
                  {item.label}
                </button>
                <i aria-hidden="true"></i>
              </Fragment>
            ))}
          </div>
        ))}
      </div>
    </nav>
  )
}
