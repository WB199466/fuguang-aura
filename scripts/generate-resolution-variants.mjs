#!/usr/bin/env node
/**
 * 从现有 1080P 壁纸生成多清晰度样张：
 *   手机壁纸（9:16）→ 2K 1440×2560（另保留原 1080×1920 作为 1080P 档）
 *   电脑壁纸（16:9）→ 2K 2560×1440、4K 3840×2160（另保留原 1920×1080 作为 1080P 档）
 * 输出到 public/v2/resolutions/<slug>-<key>.webp。
 * 注意：源图小于目标分辨率，高像素档位由源图做 Lanczos 放大并轻微锐化，不等同于重新渲染。
 */
import { mkdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = process.cwd()
const WORKS_PATH = path.join(ROOT, 'data', 'fuguang', 'works.json')
const OUT_DIR = path.join(ROOT, 'public', 'v2', 'resolutions')

const TARGETS = {
  phone: [
    { key: '2k', width: 1440, height: 2560 },
  ],
  desktop: [
    { key: '2k', width: 2560, height: 1440 },
    { key: '4k', width: 3840, height: 2160 },
  ],
}

const works = JSON.parse(await readFile(WORKS_PATH, 'utf8'))
await mkdir(OUT_DIR, { recursive: true })

let count = 0
let bytes = 0
for (const work of works) {
  const source = path.join(ROOT, 'public', work.image.replace(/^\/+/, ''))
  const sourceMeta = await sharp(source).metadata()
  for (const target of TARGETS[work.device] ?? []) {
    const out = path.join(OUT_DIR, `${work.slug}-${target.key}.webp`)
    const upscaled = (sourceMeta.width ?? 0) < target.width || (sourceMeta.height ?? 0) < target.height
    let pipeline = sharp(source)
      .rotate()
      .resize(target.width, target.height, { fit: 'cover', position: 'centre', kernel: 'lanczos3' })
    if (upscaled) {
      pipeline = pipeline.sharpen({ sigma: 0.55, m1: 0.4, m2: 0.6 })
    }
    await pipeline.webp({ quality: 84, effort: 4, smartSubsample: true }).toFile(out)
    const info = await stat(out)
    bytes += info.size
    count += 1
    console.log(`✓ ${work.slug} ${target.key} ${target.width}×${target.height} ${(info.size / 1024).toFixed(0)} KB${upscaled ? ' ↑' : ''}`)
  }
}
console.log(`\nDone: ${count} files · ${(bytes / 1024 / 1024).toFixed(1)} MB → public/v2/resolutions/`)
