/**
 * 星门专用小星粒图：从 /v2/thumbs 生成 256px 宽的轻量 WebP。
 * 星门要同时加载 36 张图；线上首包较慢时，480px 版本可能超过加载等待窗口。
 * 输出：public/v2/gate-thumbs/<slug>.webp
 */
import { mkdir, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(root, 'public', 'v2', 'thumbs')
const outDir = path.join(root, 'public', 'v2', 'gate-thumbs')

await mkdir(outDir, { recursive: true })
const files = (await readdir(srcDir)).filter((name) => name.endsWith('.webp')).sort()
let total = 0
for (const file of files) {
  const out = path.join(outDir, file)
  await sharp(path.join(srcDir, file))
    .resize({ width: 256, withoutEnlargement: true })
    .webp({ quality: 78, effort: 5 })
    .toFile(out)
  total += (await stat(out)).size
}
console.log(`gate thumbs: ${files.length} files, ${(total / 1024).toFixed(1)} KB -> public/v2/gate-thumbs`)
