/**
 * 浮光宇宙 V2 — 访客 cookie（fg_vid）与客户端 IP 解析。
 *
 * cookie 契约（IMPLEMENTATION-BRIEF §3）：
 *   name=fg_vid · HttpOnly · SameSite=Lax · Path=/ · Max-Age=31536000（1 年）
 *   **不默认加 Secure** —— 本地验收/测试走 http://127.0.0.1，Secure cookie 会被浏览器丢弃。
 *   上线到 HTTPS 时设置环境变量 `FUGUANG_COOKIE_SECURE=1` 开启 Secure（见 platform-report.md）。
 */
import { randomUUID } from 'node:crypto'
import type { NextRequest, NextResponse } from 'next/server'

export const VISITOR_COOKIE = 'fg_vid'
export const VISITOR_COOKIE_MAX_AGE = 31_536_000 // 1 年（秒）

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface VisitorIdentity {
  visitorId: string
  /** 本次请求是否新签发（或替换了非法值）访客 ID —— 为 true 时响应需 Set-Cookie。 */
  issued: boolean
}

/**
 * 从请求 cookie 解析访客 ID；缺失或不是合法 UUID 时用 crypto.randomUUID() 新签发一个。
 * 只接受 UUID 形态，避免把任意字符串当作键写入 likes.json。
 */
export function resolveVisitor(request: NextRequest): VisitorIdentity {
  const raw = request.cookies.get(VISITOR_COOKIE)?.value
  if (typeof raw === 'string') {
    const candidate = raw.trim()
    if (UUID_RE.test(candidate)) {
      return { visitorId: candidate.toLowerCase(), issued: false }
    }
  }
  return { visitorId: randomUUID(), issued: true }
}

/** 仅在本次新签发访客 ID 时给响应附加 Set-Cookie。 */
export function attachVisitorCookie(response: NextResponse, visitorId: string): NextResponse {
  response.cookies.set({
    name: VISITOR_COOKIE,
    value: visitorId,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: VISITOR_COOKIE_MAX_AGE,
    // 显式 opt-in 或 Vercel 线上环境；本地 http 默认不带 Secure（否则浏览器会丢弃）。
    secure: process.env.FUGUANG_COOKIE_SECURE === '1' || process.env.VERCEL === '1',
  })
  return response
}

const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/
const IPV6_CHARS_RE = /^[0-9a-fA-F:.]+$/

/** 把候选值规范成 IP 形态的限流键；不像 IP 的值一律拒绝（不回显、不截断成任意字符串）。 */
function normaliseIp(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null
  let candidate = raw.trim()
  if (candidate === '') return null

  // 部分代理会带端口：`1.2.3.4:5678` 或 `[2001:db8::1]:443`。
  if (/^\[[0-9a-fA-F:.]+\](?::\d{1,5})?$/.test(candidate)) {
    candidate = candidate.slice(1, candidate.lastIndexOf(']'))
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d{1,5}$/.test(candidate)) {
    candidate = candidate.slice(0, candidate.lastIndexOf(':'))
  }
  // IPv6 zone id（fe80::1%eth0）对限流没有意义，去掉。
  const zone = candidate.indexOf('%')
  if (zone > 0) candidate = candidate.slice(0, zone)
  if (candidate.length === 0 || candidate.length > 64) return null

  if (IPV4_RE.test(candidate)) {
    const octets = candidate.split('.')
    if (octets.some((part) => Number(part) > 255)) return null
    return octets.map((part) => String(Number(part))).join('.')
  }
  if (candidate.includes(':') && IPV6_CHARS_RE.test(candidate)) {
    const lower = candidate.toLowerCase()
    // Node 的 socket.remoteAddress 常是 IPv4-mapped 形态（::ffff:127.0.0.1），归一成 IPv4，
    // 让同一来源经不同代理写法得到同一个限流桶。
    if (lower.startsWith('::ffff:') && IPV4_RE.test(lower.slice(7))) return normaliseIp(lower.slice(7))
    return lower
  }
  return null
}

/**
 * 客户端 IP（仅用于限流键）：
 *   X-Forwarded-For **最右一跳** → X-Real-IP → NextRequest.ip → 'local'
 *
 * 为什么不能取最左：X-Forwarded-For 最左是客户端可任意填写的值，攻击者每次换一个就能绕开限流。
 * 最右一跳是离本服务最近的代理写入/追加的地址（nginx：`proxy_set_header X-Forwarded-For
 * $proxy_add_x_forwarded_for;` 会把对端地址追加到最右；直接覆盖成 `$remote_addr` 也可以）。
 * Next.js 14 在请求未带 XFF 时会用 socket.remoteAddress 自动补上 `x-forwarded-for`，
 * 因此本地直连且不带 XFF 时拿到的是真实回环地址（::1 / 127.0.0.1）。
 *
 * 残余风险（见 platform-report.md 上线清单）：服务**直接暴露**公网时，客户端自带的 XFF
 * 会被 Next 原样保留（不会追加 socket 地址），右跳仍可被伪造。上线必须让源站只接受可信
 * 反向代理流量，并由代理**覆盖/清洗** X-Forwarded-For（部署配置项，不靠应用层猜测跳数）。
 */
export function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const parts = forwarded.split(',')
    const last = normaliseIp(parts[parts.length - 1])
    if (last) return last
  }
  const realIp = normaliseIp(request.headers.get('x-real-ip'))
  if (realIp) return realIp
  const nextIp = (request as NextRequest & { ip?: string }).ip
  const fromNext = normaliseIp(nextIp)
  if (fromNext) return fromNext
  return 'local'
}
