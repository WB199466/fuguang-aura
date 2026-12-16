// Accessibility suite: axe-core (WCAG 2 A/AA + 2.1 A/AA) + structural basics.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { Suite, assert, ARTIFACTS_DIR, attachDiagnostics, ensureDir, relArtifact, settle, sleep } from './lib/harness.mjs'

const require = createRequire(import.meta.url)

const PAGES = [
  { id: 'gate', path: '/', label: '星门 /' },
  { id: 'explore', path: '/explore', label: '首页 /explore' },
  { id: 'wallpaper', path: '/wallpaper/tianque-xuanyu', label: '详情页 /wallpaper/tianque-xuanyu' },
]

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

function squashViolation(v) {
  return {
    id: v.id,
    impact: v.impact,
    help: v.help,
    description: v.description,
    helpUrl: v.helpUrl,
    nodes: v.nodes.slice(0, 6).map(n => ({ target: n.target, html: n.html, failureSummary: n.failureSummary })),
    nodeCount: v.nodes.length,
  }
}

async function runAxe(page) {
  const axePath = require.resolve('axe-core/axe.min.js')
  await page.evaluate(src => {
    // eslint-disable-next-line no-new-func
    ;(0, eval)(src)
  }, fs.readFileSync(axePath, 'utf8'))
  return page.evaluate(
    async tags => {
      const res = await window.axe.run(document, {
        runOnly: { type: 'tag', values: tags },
        resultTypes: ['violations', 'incomplete'],
      })
      return {
        violations: res.violations,
        incomplete: res.incomplete.map(v => ({ id: v.id, impact: v.impact, nodeCount: v.nodes.length })),
        testEngine: res.testEngine,
        url: res.url,
      }
    },
    AXE_TAGS,
  )
}

async function structureProbe(page) {
  return page.evaluate(() => {
    const vis = el => {
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0
    }
    const text = el => (el.innerText || el.textContent || '').trim()
    const accName = el => {
      const al = (el.getAttribute('aria-label') || '').trim()
      if (al) return al
      const lb = el.getAttribute('aria-labelledby')
      if (lb) {
        const t = lb
          .split(/\s+/)
          .map(id => text(document.getElementById(id) || document.createElement('span')))
          .join(' ')
          .trim()
        if (t) return t
      }
      const t = text(el)
      if (t) return t
      const title = (el.getAttribute('title') || '').trim()
      if (title) return title
      const img = el.querySelector('img[alt]')
      if (img && img.alt.trim()) return img.alt.trim()
      const svgTitle = el.querySelector('svg title')
      if (svgTitle && text(svgTitle)) return text(svgTitle)
      return ''
    }
    const all = Array.from(document.querySelectorAll('*'))
    const dupIds = {}
    for (const el of all) if (el.id) dupIds[el.id] = (dupIds[el.id] || 0) + 1
    const duplicateIds = Object.entries(dupIds)
      .filter(([, n]) => n > 1)
      .map(([id, n]) => ({ id, n }))
    const h1s = all.filter(el => el.tagName === 'H1')
    const visibleH1 = h1s.filter(vis)
    const imgs = Array.from(document.querySelectorAll('img'))
    const imgNoAltAttr = imgs.filter(i => !i.hasAttribute('alt')).map(i => i.getAttribute('src'))
    const imgEmptyAlt = imgs
      .filter(i => i.hasAttribute('alt') && i.alt.trim() === '' && !i.closest('[aria-hidden="true"]') && i.getAttribute('aria-hidden') !== 'true')
      .map(i => i.getAttribute('src'))
    const unnamedButtons = Array.from(document.querySelectorAll('button, [role="button"]'))
      .filter(vis)
      .filter(el => !accName(el) && el.getAttribute('aria-hidden') !== 'true')
      .map(el => ({ cls: String(el.className).slice(0, 80), html: el.outerHTML.slice(0, 160) }))
    const unnamedLinks = Array.from(document.querySelectorAll('a[href]'))
      .filter(vis)
      .filter(el => !accName(el) && el.getAttribute('aria-hidden') !== 'true')
      .map(el => ({ href: el.getAttribute('href'), html: el.outerHTML.slice(0, 160) }))
    return {
      lang: document.documentElement.lang,
      title: document.title,
      h1Count: h1s.length,
      visibleH1Count: visibleH1.length,
      visibleH1Text: visibleH1.map(text),
      imgCount: imgs.length,
      imgNoAltAttr,
      imgEmptyAlt,
      unnamedButtons,
      unnamedLinks,
      duplicateIds,
      idsTotal: all.filter(e => e.id).length,
    }
  })
}

export async function runA11ySuite({ base, browser }) {
  const s = new Suite('a11y', '可访问性：axe-core WCAG A/AA + 唯一 h1 / 图片 alt / 可访问名 / 重复 id / lang')
  const axeDir = ensureDir(path.join(ARTIFACTS_DIR, 'axe'))
  const axeReport = {}

  async function open(viewport) {
    const ctx = await browser.newContext({ viewport })
    const page = await ctx.newPage()
    attachDiagnostics(page)
    return { ctx, page }
  }

  for (const p of PAGES) {
    await s.check(`A11Y-axe-${p.id}`, `axe（WCAG 2 A/AA + 2.1 A/AA）@1440 ${p.label}：无 critical/serious 违规`, async () => {
      const { ctx, page } = await open({ width: 1440, height: 900 })
      try {
        const resp = await page.goto(base + p.path, { waitUntil: 'domcontentloaded', timeout: 30000 })
        assert(resp && resp.status() === 200, `status ${resp ? resp.status() : 'null'}`)
        await settle(page, 6000)
        await sleep(500)
        const res = await runAxe(page)
        const violations = res.violations.map(squashViolation)
        const serious = violations.filter(v => v.impact === 'critical' || v.impact === 'serious')
        axeReport[p.id] = { url: p.path, violations, incomplete: res.incomplete, testEngine: res.testEngine }
        const file = path.join(axeDir, `axe-${p.id}.json`)
        fs.writeFileSync(file, JSON.stringify(axeReport[p.id], null, 2))
        const summary = violations.map(v => `${v.id}(${v.impact})×${v.nodeCount}`)
        if (serious.length) {
          throw new Error(`axe critical/serious: ${summary.join(', ')}; see ${relArtifact(file)}; first: ${JSON.stringify(serious[0].nodes[0] || {})}`)
        }
        return { details: { violations: summary, incomplete: res.incomplete, evidence: relArtifact(file) }, evidence: [relArtifact(file)] }
      } finally {
        await ctx.close()
      }
    })
  }

  await s.check('A11Y-axe-explore-390', 'axe @390×844 /explore：无 critical/serious 违规', async () => {
    const { ctx, page } = await open({ width: 390, height: 844 })
    try {
      await page.goto(base + '/explore', { waitUntil: 'domcontentloaded', timeout: 30000 })
      await settle(page, 6000)
      await sleep(500)
      const res = await runAxe(page)
      const violations = res.violations.map(squashViolation)
      axeReport['explore-390'] = { url: '/explore', violations, incomplete: res.incomplete }
      const file = path.join(axeDir, 'axe-explore-390.json')
      fs.writeFileSync(file, JSON.stringify(axeReport['explore-390'], null, 2))
      const serious = violations.filter(v => v.impact === 'critical' || v.impact === 'serious')
      const summary = violations.map(v => `${v.id}(${v.impact})×${v.nodeCount}`)
      if (serious.length) throw new Error(`axe critical/serious: ${summary.join(', ')}; see ${relArtifact(file)}`)
      return { details: { violations: summary }, evidence: [relArtifact(file)] }
    } finally {
      await ctx.close()
    }
  })

  for (const p of PAGES) {
    await s.check(`A11Y-struct-${p.id}`, `结构 @1440 ${p.label}：唯一可见 h1 / img 有 alt / button+link 有可访问名 / 无重复 id / lang=zh-CN`, async () => {
      const { ctx, page } = await open({ width: 1440, height: 900 })
      try {
        await page.goto(base + p.path, { waitUntil: 'domcontentloaded', timeout: 30000 })
        await settle(page, 6000)
        const probe = await structureProbe(page)
        const problems = []
        if (!probe.lang || !probe.lang.toLowerCase().startsWith('zh')) problems.push(`html lang=${JSON.stringify(probe.lang)}`)
        if (!probe.title) problems.push('empty <title>')
        if (probe.visibleH1Count !== 1) problems.push(`visible h1 count=${probe.visibleH1Count} (all h1=${probe.h1Count}) texts=${JSON.stringify(probe.visibleH1Text)}`)
        if (probe.imgNoAltAttr.length) problems.push(`img without alt attr: ${JSON.stringify(probe.imgNoAltAttr.slice(0, 5))}`)
        if (probe.imgEmptyAlt.length) problems.push(`content img with empty alt: ${JSON.stringify(probe.imgEmptyAlt.slice(0, 5))}`)
        if (probe.unnamedButtons.length) problems.push(`unnamed buttons: ${JSON.stringify(probe.unnamedButtons.slice(0, 5))}`)
        if (probe.unnamedLinks.length) problems.push(`unnamed links: ${JSON.stringify(probe.unnamedLinks.slice(0, 5))}`)
        if (probe.duplicateIds.length) problems.push(`duplicate ids: ${JSON.stringify(probe.duplicateIds.slice(0, 10))}`)
        if (problems.length) throw new Error(problems.join(' | '))
        return { details: { h1: probe.visibleH1Text, imgCount: probe.imgCount, idsTotal: probe.idsTotal } }
      } finally {
        await ctx.close()
      }
    })
  }

  fs.writeFileSync(path.join(axeDir, 'axe-summary.json'), JSON.stringify(axeReport, null, 2))
  s.note('axe raw reports: tests/artifacts/axe/axe-*.json')
  return s.finish()
}
