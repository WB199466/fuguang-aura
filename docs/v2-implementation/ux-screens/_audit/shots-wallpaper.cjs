const path = require('path')
const fs = require('fs')
const { chromium } = require('D:/BZTEST-网站项目/site/node_modules/playwright-core')
const BASE = process.env.UX_BASE || 'http://127.0.0.1:3100'
const OUT = path.join(__dirname, '..')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
;(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-device-scale-factor=1', '--hide-scrollbars'] })
  const res = {}
  // desktop clean top + scrolled state
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' })
    await page.evaluate(() => document.fonts && document.fonts.ready); await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(OUT, 'wallpaper-desktop-top.png') })
    res.small = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => !e.children.length && (e.innerText || '').trim() && parseFloat(getComputedStyle(e).fontSize) < 8.5).map(e => ({ tag: e.tagName, cls: e.className, text: e.innerText.trim().slice(0, 30), fs: getComputedStyle(e).fontSize, rect: (() => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] })() })))
    res.headerAt0 = await page.evaluate(() => ({ scrollY, top: Math.round(document.querySelector('.wp-header').getBoundingClientRect().top), scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior }))
    await page.evaluate(() => window.scrollTo({ top: 700, behavior: 'instant' })); await page.waitForTimeout(500)
    res.scrolled = await page.evaluate(() => ({ scrollY, headerTop: Math.round(document.querySelector('.wp-header').getBoundingClientRect().top), mediaTop: Math.round(document.querySelector('.wp-media').getBoundingClientRect().top), mediaBottom: Math.round(document.querySelector('.wp-media').getBoundingClientRect().bottom), scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior }))
    await page.screenshot({ path: path.join(OUT, 'wallpaper-desktop-scrolled.png') })
    await ctx.close()
  }
  // mobile clean top
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' })
    await page.evaluate(() => document.fonts && document.fonts.ready); await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(OUT, 'wallpaper-mobile-top.png') })
    res.mobileHeaderAt0 = await page.evaluate(() => ({ scrollY, top: Math.round(document.querySelector('.wp-header').getBoundingClientRect().top), h: Math.round(document.querySelector('.wp-header').getBoundingClientRect().height) }))
    await ctx.close()
  }
  // tablet clean top
  {
    const ctx = await browser.newContext({ viewport: { width: 768, height: 1024 } })
    const page = await ctx.newPage()
    await page.goto(BASE + '/wallpaper/tianque-xuanyu', { waitUntil: 'load' })
    await page.evaluate(() => document.fonts && document.fonts.ready); await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(OUT, 'wallpaper-tablet-top.png') })
    await ctx.close()
  }
  await browser.close()
  fs.writeFileSync(path.join(__dirname, 'shots-wallpaper.json'), JSON.stringify(res, null, 2))
  console.log(JSON.stringify(res, null, 1))
})()
