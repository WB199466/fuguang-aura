#!/usr/bin/env node
/**
 * 浮光宇宙 V2 — 清空本地测试数据（likes / downloads / submissions / rate-limit）。
 *
 * 用法（先停掉正在跑的服务再清，避免内存中的旧请求回写）：
 *   node scripts/reset-local-data.mjs
 *   FUGUANG_DATA_DIR=D:\tmp\fg-data node scripts/reset-local-data.mjs
 *
 * 数据目录解析规则与 lib/fuguang/store.ts 保持一致：
 *   - 设置了非空 FUGUANG_DATA_DIR → path.resolve(该值)（相对路径按当前 cwd 解析）
 *   - 否则 → <仓库根>/.data/fuguang（按本脚本所在目录定位，不依赖 cwd）
 *
 * 只删除 store 自己管理的数据：
 *   - dataDir 顶层的 likes.json / downloads.json / submissions.json、
 *     旧版遗留的 rate-limit.json，以及残留的 `.<name>.<pid>.<rand>.tmp` 临时文件；
 *   - dataDir/rate-limit/ 目录内形如 `<32 hex>.json` 的投稿限流桶文件与桶写入残留的 `.tmp`；
 * 不会递归删除其他目录，不会碰无关文件（如 .gitkeep、keep.txt）。目录清空后尝试删除空目录。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const KNOWN_FILES = ['likes.json', 'downloads.json', 'submissions.json', 'rate-limit.json']
const RATE_LIMIT_DIR = 'rate-limit'
const RATE_LIMIT_BUCKET_RE = /^[0-9a-f]{32}\.json$/
const TMP_RE = /^\..+\.\d+\.[0-9a-f]+\.tmp$/

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')

const override = process.env.FUGUANG_DATA_DIR
const dataDir =
  typeof override === 'string' && override.trim() !== ''
    ? path.resolve(override.trim())
    : path.join(repoRoot, '.data', 'fuguang')
const resolvedDir = path.resolve(dataDir)

/** 防呆：只允许操作指定目录的直接子文件（不允许子目录/上级路径/绝对路径逃逸）。 */
function isDirectChild(dir, file) {
  const resolved = path.resolve(file)
  const rel = path.relative(dir, resolved)
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel) && path.dirname(resolved) === dir
}

function main() {
  let entries
  try {
    entries = fs.readdirSync(resolvedDir, { withFileTypes: true })
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      console.log(`[fuguang] 数据目录不存在，无需清理：${resolvedDir}`)
      return
    }
    throw err
  }

  const known = new Set(KNOWN_FILES)
  const removed = []
  const skipped = []
  let rateLimitEntry = null

  for (const entry of entries) {
    const name = entry.name
    if (name === RATE_LIMIT_DIR && entry.isDirectory()) {
      rateLimitEntry = entry
      continue
    }
    const isKnown = known.has(name)
    const isTmp = TMP_RE.test(name)
    if (!isKnown && !isTmp) {
      skipped.push(name)
      continue
    }
    if (!entry.isFile() && !entry.isSymbolicLink()) {
      skipped.push(name)
      continue
    }
    const target = path.resolve(resolvedDir, name)
    if (!isDirectChild(resolvedDir, target)) {
      skipped.push(name)
      continue
    }
    try {
      fs.unlinkSync(target)
      removed.push(name)
    } catch (err) {
      if (err && err.code === 'ENOENT') continue
      throw err
    }
  }

  // 投稿限流桶目录：只清理由 store 生成的 `<32 hex>.json` 与 `.tmp`，其他文件一律不碰。
  if (rateLimitEntry) {
    const bucketDir = path.resolve(resolvedDir, RATE_LIMIT_DIR)
    let bucketEntries = []
    try {
      bucketEntries = fs.readdirSync(bucketDir, { withFileTypes: true })
    } catch (err) {
      if (!err || err.code !== 'ENOENT') throw err
    }
    for (const entry of bucketEntries) {
      const name = entry.name
      const isBucket = RATE_LIMIT_BUCKET_RE.test(name)
      const isTmp = TMP_RE.test(name)
      if (!isBucket && !isTmp) {
        skipped.push(`${RATE_LIMIT_DIR}/${name}`)
        continue
      }
      if (!entry.isFile()) {
        skipped.push(`${RATE_LIMIT_DIR}/${name}`)
        continue
      }
      const target = path.resolve(bucketDir, name)
      if (!isDirectChild(bucketDir, target)) {
        skipped.push(`${RATE_LIMIT_DIR}/${name}`)
        continue
      }
      try {
        fs.unlinkSync(target)
        removed.push(`${RATE_LIMIT_DIR}/${name}`)
      } catch (err) {
        if (err && err.code === 'ENOENT') continue
        throw err
      }
    }
    try {
      if (fs.readdirSync(bucketDir).length === 0) fs.rmdirSync(bucketDir)
    } catch {
      /* 目录非空/被占用：保留 */
    }
  }

  let removedDir = false
  try {
    if (fs.readdirSync(resolvedDir).length === 0) {
      fs.rmdirSync(resolvedDir)
      removedDir = true
    }
  } catch {
    /* 目录非空/被占用：保留 */
  }

  console.log(`[fuguang] 数据目录：${resolvedDir}`)
  if (removed.length === 0) {
    console.log('[fuguang] 没有需要清理的本地数据文件（likes / downloads / submissions / rate-limit 桶均不存在）。')
  } else {
    console.log(`[fuguang] 已删除 ${removed.length} 个文件：${removed.join(', ')}`)
  }
  if (removedDir) console.log('[fuguang] 数据目录已清空并移除。')
  if (skipped.length > 0) console.log(`[fuguang] 未触碰以下无关条目：${skipped.join(', ')}`)
  console.log('[fuguang] 重置完成：作品种子数据（data/fuguang/*.json）不受影响。')
}

try {
  main()
} catch (err) {
  console.error('[fuguang] 重置失败：', err && err.message ? err.message : err)
  process.exitCode = 1
}
