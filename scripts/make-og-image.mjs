// 生成全站默认分享图 public/v2/og/default.jpg（1200×630）：
// 用站内天阙悬舆主视觉 + 站点字体，改成 1200×630 后截图。
// 用法（site/ 下）：node scripts/make-og-image.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { CHROME_PATH } from '../tests/qa/lib/harness.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'v2', 'og', 'default.jpg')
const HERO = path.join(ROOT, 'public', 'v2', 'gallery', 'tianque-xuanyu.webp')
const FONT_SERIF = path.join(ROOT, 'public', 'v2', 'fonts', 'NotoSerifSC-VF.woff2')
const FONT_SANS = path.join(ROOT, 'public', 'v2', 'fonts', 'NotoSansSC-VF.woff2')

// Chromium 不允许 about:blank 页面读 file:// 资源，图片和字体都内联成 data URL。
const dataUrl = (p, mime) => `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  @font-face { font-family: "OgSerif"; src: url("${dataUrl(FONT_SERIF, 'font/woff2')}") format("woff2"); font-weight: 100 900; }
  @font-face { font-family: "OgSans"; src: url("${dataUrl(FONT_SANS, 'font/woff2')}") format("woff2"); font-weight: 100 900; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1200px; height: 630px; overflow: hidden; }
  body {
    position: relative;
    background: #050305 url("${dataUrl(HERO, 'image/webp')}") center / cover no-repeat;
    color: #fff4e4;
    font-family: "OgSans", sans-serif;
  }
  .shade {
    position: absolute; inset: 0;
    background:
      linear-gradient(90deg, rgba(5,3,5,.94) 0%, rgba(5,3,5,.86) 30%, rgba(5,3,5,.55) 50%, rgba(5,3,5,.05) 75%),
      linear-gradient(0deg, rgba(5,3,5,.75) 0%, rgba(5,3,5,.15) 38%, transparent 60%);
  }
  .frame { position: absolute; inset: 26px; border: 1px solid rgba(232,195,122,.35); }
  .copy { position: absolute; left: 76px; top: 86px; width: 640px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .seal {
    width: 46px; height: 46px; display: grid; place-items: center;
    background: #b3201f; color: #fff4e4; font-family: "OgSerif", serif; font-weight: 900;
    font-size: 26px; line-height: 1;
  }
  .brand-name { font-family: "OgSerif", serif; font-weight: 700; font-size: 30px; letter-spacing: .12em; }
  .brand-en { font-size: 13px; letter-spacing: .3em; color: rgba(255,244,228,.6); margin-top: 6px; }
  h1 {
    font-family: "OgSerif", serif; font-weight: 700; font-size: 82px; line-height: 1.18;
    letter-spacing: .02em; margin-top: 56px;
    text-shadow: 0 4px 30px rgba(0,0,0,.55);
  }
  h1 em { font-style: normal; color: #e8c37a; }
  .line { margin-top: 22px; font-size: 25px; letter-spacing: .08em; color: rgba(255,244,228,.82); }
  .foot {
    position: absolute; left: 76px; bottom: 54px; display: flex; align-items: center; gap: 18px;
    font-size: 17px; letter-spacing: .08em; color: rgba(255,244,228,.72);
  }
  .dot { width: 4px; height: 4px; border-radius: 50%; background: #e8c37a; }
  .url { color: #e8c37a; font-weight: 700; }
</style>
</head>
<body>
  <div class="shade"></div>
  <div class="frame"></div>
  <div class="copy">
    <div class="brand">
      <div class="seal">浮</div>
      <div>
        <div class="brand-name">浮光宇宙</div>
        <div class="brand-en">FUGUANG UNIVERSE</div>
      </div>
    </div>
    <h1>每一屏，<br>都值得<em>一眼惊艳</em></h1>
    <div class="line">以东方为坐标，向星海借光</div>
  </div>
  <div class="foot">
    <span class="url">fuguang.art</span>
    <span class="dot"></span>
    <span>36 件东方赛博壁纸</span>
    <span class="dot"></span>
    <span>手机 9:16 · 电脑 16:9</span>
  </div>
</body>
</html>`

const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  await page.screenshot({ path: OUT, type: 'jpeg', quality: 88 })
  console.log(`wrote ${path.relative(ROOT, OUT)} (${fs.statSync(OUT).size} bytes)`)
} finally {
  await browser.close()
}
