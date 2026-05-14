'use client'

import { useState, useEffect, useMemo } from 'react'
import wallpapersData from '@/data/wallpapers.json'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

interface Wallpaper {
  id: string
  image: string
  category: string
  tags?: string[]
  aspectRatio?: '9:16' | '16:9' | '1:1'
  createdAt: string
}

const wallpapers = wallpapersData as Wallpaper[]

export default function MiniCalendar() {
  const [currentDate, setCurrentDate] = useState(new Date())
  
  // 获取有壁纸发布的日期集合
  const wallpaperDates = useMemo(() => {
    const dates = new Set<string>()
    wallpapers.forEach(w => {
      if (w.createdAt) {
        const date = new Date(w.createdAt)
        const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
        dates.add(key)
      }
    })
    return dates
  }, [])

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()

  // 计算当月第一天是星期几
  const firstDayOfMonth = new Date(year, month, 1).getDay()
  // 获取当月天数
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  // 获取上个月天数
  const daysInPrevMonth = new Date(year, month, 0).getDate()

  // 构建日历网格
  const calendarDays = useMemo(() => {
    const days: Array<{ day: number; isCurrentMonth: boolean; date: Date; hasWallpaper: boolean }> = []
    
    // 上个月的日期
    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i
      const date = new Date(year, month - 1, day)
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      days.push({
        day,
        isCurrentMonth: false,
        date,
        hasWallpaper: wallpaperDates.has(key)
      })
    }
    
    // 当月的日期
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day)
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      days.push({
        day,
        isCurrentMonth: true,
        date,
        hasWallpaper: wallpaperDates.has(key)
      })
    }
    
    // 下个月的日期，填充到42格（6行）
    const remaining = 42 - days.length
    for (let day = 1; day <= remaining; day++) {
      const date = new Date(year, month + 1, day)
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      days.push({
        day,
        isCurrentMonth: false,
        date,
        hasWallpaper: wallpaperDates.has(key)
      })
    }
    
    return days
  }, [year, month, firstDayOfMonth, daysInMonth, wallpaperDates])

  const today = new Date()
  const isToday = (date: Date) => 
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()

  const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1))
  }

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1))
  }

  return (
    <div className="card-base p-3">
      {/* 标题栏 */}
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={prevMonth}
          className="w-6 h-6 flex items-center justify-center text-fg-gold hover:bg-fg-gold/10 rounded transition-colors"
        >
          ‹
        </button>
        <div className="text-sm font-medium text-fg-gold">
          {year}年{monthNames[month]}
        </div>
        <button
          onClick={nextMonth}
          className="w-6 h-6 flex items-center justify-center text-fg-gold hover:bg-fg-gold/10 rounded transition-colors"
        >
          ›
        </button>
      </div>

      {/* 星期标题 */}
      <div className="grid grid-cols-7 gap-0.5 mb-1">
        {WEEKDAYS.map((day, idx) => (
          <div
            key={day}
            className={`text-center text-[10px] ${
              idx === 0 || idx === 6 ? 'text-fg-gold/60' : 'text-fg-text-secondary'
            }`}
          >
            {day}
          </div>
        ))}
      </div>

      {/* 日期网格 */}
      <div className="grid grid-cols-7 gap-0.5">
        {calendarDays.map((item, idx) => (
          <div
            key={idx}
            className={`
              relative flex flex-col items-center justify-center h-6 text-[11px]
              ${item.isCurrentMonth ? 'text-fg-text' : 'text-fg-text-secondary/40'}
            `}
          >
            <span className={`
              ${isToday(item.date) ? 'bg-fg-gold text-fg-bg rounded-full w-5 h-5 flex items-center justify-center font-medium' : ''}
            `}>
              {item.day}
            </span>
            {/* 有壁纸的小圆点 */}
            {item.hasWallpaper && (
              <span className="absolute bottom-0 w-1 h-1 bg-fg-gold rounded-full" />
            )}
          </div>
        ))}
      </div>

      {/* 图例 */}
      <div className="mt-2 flex items-center justify-center gap-3 text-[10px] text-fg-text-secondary">
        <div className="flex items-center gap-1">
          <span className="w-2 h-2 bg-fg-gold rounded-full" />
          <span>有壁纸</span>
        </div>
      </div>
    </div>
  )
}
