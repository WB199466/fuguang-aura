#!/usr/bin/env node
/**
 * 从 data/fuguang/daily/*.json 生成 index.json：只收 status==="approved" 且非 demo 的条目。
 * 用法：node scripts/build-daily-index.mjs
 * 改/加 daily 条目后必须重跑；lib/fuguang/daily.ts 静态 import index.json。
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'data', 'fuguang', 'daily')
const files = (await readdir(dir)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()
const entries = []
for (const file of files) {
  const entry = JSON.parse(await readFile(path.join(dir, file), 'utf8'))
  const ok = entry.status === 'approved' && !entry.demo
  console.log(`${ok ? '✓ include' : '· skip   '} ${file}  status=${entry.status}${entry.demo ? ' demo' : ''}`)
  if (ok) entries.push(entry)
}
entries.sort((a, b) => String(b.date).localeCompare(String(a.date)))
const index = { generatedAt: new Date().toISOString(), entries }
await writeFile(path.join(dir, 'index.json'), JSON.stringify(index, null, 2) + '\n', 'utf8')
console.log(`index.json: ${entries.length} approved entries`)
