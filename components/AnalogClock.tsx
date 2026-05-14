'use client'

import { useState, useEffect } from 'react'

interface ClockTime {
  hours: number
  minutes: number
  seconds: number
}

export default function AnalogClock() {
  const [time, setTime] = useState<ClockTime>({ hours: 0, minutes: 0, seconds: 0 })

  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      setTime({
        hours: now.getHours(),
        minutes: now.getMinutes(),
        seconds: now.getSeconds()
      })
    }

    updateTime()
    const interval = setInterval(updateTime, 1000)
    return () => clearInterval(interval)
  }, [])

  // 计算指针角度
  const secondsAngle = time.seconds * 6
  const minutesAngle = time.minutes * 6 + time.seconds * 0.1
  const hoursAngle = (time.hours % 12) * 30 + time.minutes * 0.5

  // 格式化数字时间
  const formatTime = (num: number) => num.toString().padStart(2, '0')

  return (
    <div className="card-base p-3 flex flex-col items-center">
      {/* SVG 时钟 */}
      <div className="relative w-[120px] h-[120px]">
        <svg viewBox="0 0 120 120" className="w-full h-full">
          {/* 外圈背景 */}
          <circle cx="60" cy="60" r="58" fill="#1a1a1a" stroke="#c9a96e" strokeWidth="2" />
          
          {/* 小时刻度 - 12个主刻度 */}
          {[...Array(12)].map((_, i) => {
            const angle = (i * 30 - 90) * (Math.PI / 180)
            const x1 = 60 + 46 * Math.cos(angle)
            const y1 = 60 + 46 * Math.sin(angle)
            const x2 = 60 + 52 * Math.cos(angle)
            const y2 = 60 + 52 * Math.sin(angle)
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#c9a96e"
                strokeWidth={i % 3 === 0 ? 2 : 1}
                strokeLinecap="round"
              />
            )
          })}

          {/* 分钟刻度 - 60个 */}
          {[...Array(60)].map((_, i) => {
            if (i % 5 === 0) return null // 跳过主刻度位置
            const angle = (i * 6 - 90) * (Math.PI / 180)
            const x1 = 60 + 50 * Math.cos(angle)
            const y1 = 60 + 50 * Math.sin(angle)
            const x2 = 60 + 52 * Math.cos(angle)
            const y2 = 60 + 52 * Math.sin(angle)
            return (
              <line
                key={`min-${i}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#666666"
                strokeWidth="0.5"
                strokeLinecap="round"
              />
            )
          })}

          {/* 罗马数字 */}
          <text x="60" y="22" textAnchor="middle" fill="#c9a96e" fontSize="8" fontFamily="serif">XII</text>
          <text x="100" y="63" textAnchor="middle" fill="#c9a96e" fontSize="8" fontFamily="serif">III</text>
          <text x="60" y="104" textAnchor="middle" fill="#c9a96e" fontSize="8" fontFamily="serif">VI</text>
          <text x="20" y="63" textAnchor="middle" fill="#c9a96e" fontSize="8" fontFamily="serif">IX</text>

          {/* 时针 */}
          <line
            x1="60"
            y1="60"
            x2={60 + 24 * Math.cos((hoursAngle - 90) * Math.PI / 180)}
            y2={60 + 24 * Math.sin((hoursAngle - 90) * Math.PI / 180)}
            stroke="#c9a96e"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* 分针 */}
          <line
            x1="60"
            y1="60"
            x2={60 + 36 * Math.cos((minutesAngle - 90) * Math.PI / 180)}
            y2={60 + 36 * Math.sin((minutesAngle - 90) * Math.PI / 180)}
            stroke="#c9a96e"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* 秒针 */}
          <line
            x1="60"
            y1="60"
            x2={60 + 42 * Math.cos((secondsAngle - 90) * Math.PI / 180)}
            y2={60 + 42 * Math.sin((secondsAngle - 90) * Math.PI / 180)}
            stroke="#e74c3c"
            strokeWidth="1"
            strokeLinecap="round"
          />

          {/* 中心圆点 */}
          <circle cx="60" cy="60" r="3" fill="#c9a96e" />
          <circle cx="60" cy="60" r="1.5" fill="#1a1a1a" />
        </svg>
      </div>

      {/* 数字时间 */}
      <div className="mt-2 font-mono text-fg-gold text-sm tracking-wider">
        {formatTime(time.hours)}:{formatTime(time.minutes)}:{formatTime(time.seconds)}
      </div>
    </div>
  )
}
