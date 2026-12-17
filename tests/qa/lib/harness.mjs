// QA test harness: self-contained product server lifecycle, result recorder, assertions.
// No application code is modified by anything under tests/qa.
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'

export const QA_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const REPO_ROOT = path.resolve(QA_DIR, '..', '..')
export const ARTIFACTS_DIR = path.join(REPO_ROOT, 'tests', 'artifacts')
export const SHOTS_DIR = path.join(ARTIFACTS_DIR, 'screenshots')
const WIN = process.platform === 'win32'

function defaultChromePath() {
  const candidates = WIN
    ? ['C:/Program Files/Google/Chrome/Application/chrome.exe']
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
  return candidates.find(p => fs.existsSync(p)) || candidates[0]
}

export const CHROME_PATH = process.env.QA_CHROME || defaultChromePath()

/** Kill one local process tree. Windows uses taskkill; POSIX uses a signal (next start is single-process). */
function killPid(pid) {
  if (WIN) {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 15000 })
  } else {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {}
  }
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

/** Remove everything inside dir (dir itself is kept). Refuses to operate outside tests/artifacts. */
export function cleanDir(dir) {
  const resolved = path.resolve(dir)
  if (!resolved.startsWith(ARTIFACTS_DIR)) {
    throw new Error(`cleanDir refuses to touch ${resolved} (outside tests/artifacts)`)
  }
  fs.rmSync(resolved, { recursive: true, force: true })
  fs.mkdirSync(resolved, { recursive: true })
}

export function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

export async function waitUntil(fn, { timeout = 30000, interval = 400, label = 'condition' } = {}) {
  const start = Date.now()
  let lastErr = null
  while (Date.now() - start < timeout) {
    try {
      const v = await fn()
      if (v) return v
    } catch (e) {
      lastErr = e
    }
    await sleep(interval)
  }
  throw new Error(`waitUntil timeout (${timeout}ms) waiting for ${label}${lastErr ? `: ${lastErr.message}` : ''}`)
}

export async function health(base, timeoutMs = 1500) {
  try {
    const r = await fetch(base + '/api/health', { signal: AbortSignal.timeout(timeoutMs) })
    if (!r.ok) return null
    return await r.json()
  } catch {
    return null
  }
}

export function portInUse(port) {
  return new Promise(resolve => {
    const s = net.connect({ host: '127.0.0.1', port })
    const done = v => {
      try {
        s.destroy()
      } catch {}
      resolve(v)
    }
    s.once('connect', () => done(true))
    s.once('error', () => done(false))
    s.setTimeout(800, () => done(false))
  })
}

/** Kill whatever listens on `port`. Only used for the QA runner's own isolated port (3199). */
function listenerPids(port) {
  if (WIN) {
    const pids = []
    const r = spawnSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8', windowsHide: true, timeout: 15000 })
    for (const line of String(r.stdout || '').split(/\r?\n/)) {
      const m = line.trim().match(/^TCP\s+(\S+):(\d+)\s+\S+\s+LISTENING\s+(\d+)$/i)
      if (m && Number(m[2]) === Number(port) && Number(m[3]) > 0) pids.push(Number(m[3]))
    }
    return [...new Set(pids)]
  }
  const r = spawnSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8', timeout: 15000 })
  return [...new Set(String(r.stdout || '').split(/\s+/).map(Number).filter(n => n > 0))]
}

export async function freePort(port) {
  if (!(await portInUse(port))) return []
  const killed = []
  try {
    for (const pid of listenerPids(port)) {
      if (!killed.includes(pid)) {
        killed.push(pid)
        killPid(pid)
      }
    }
  } catch {}
  await waitUntil(async () => !(await portInUse(port)), { timeout: 15000, interval: 250, label: `port ${port} free` }).catch(() => {})
  return killed
}

/** Snapshot of the current `.next` build identity; used to detect concurrent rebuilds. */
export function buildStamp() {
  const idFile = path.join(REPO_ROOT, '.next', 'BUILD_ID')
  try {
    const st = fs.statSync(idFile)
    return { id: fs.readFileSync(idFile, 'utf8').trim(), mtimeMs: st.mtimeMs }
  } catch {
    return { id: null, mtimeMs: 0 }
  }
}

export function assertBuildUnchanged(stamp, where = '') {
  const cur = buildStamp()
  if (cur.id !== stamp.id || cur.mtimeMs !== stamp.mtimeMs) {
    throw new Error(
      `BUILD CHANGED during QA run${where ? ` (${where})` : ''}: expected ${stamp.id}@${new Date(stamp.mtimeMs).toISOString()}, ` +
        `found ${cur.id}@${new Date(cur.mtimeMs).toISOString()} — 有并发 next build，本轮结果作废，请在安静窗口重跑`,
    )
  }
}

/**
 * Verify the running server really serves the fresh build: page HTML's JS/CSS chunks must return
 * 200 with real MIME (not text/html). Catches a stale `next start` whose manifest was rebuilt.
 */
export async function verifyServedBuild(base, pages = ['/', '/explore']) {
  const assets = new Set()
  for (const p of pages) {
    const r = await fetch(base + p, { signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw new Error(`served-build check: GET ${p} -> ${r.status}`)
    const html = await r.text()
    for (const m of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g)) assets.add(m[1])
  }
  if (assets.size === 0) throw new Error('served-build check: page HTML references no _next static assets')
  for (const a of assets) {
    const r = await fetch(base + a, { signal: AbortSignal.timeout(15000) })
    const ct = r.headers.get('content-type') || ''
    if (!r.ok || ct.includes('text/html')) throw new Error(`served-build check: ${a} -> ${r.status} ${ct}`)
    await r.arrayBuffer()
  }
  return assets.size
}

export function tailFile(file, maxChars = 4000) {
  try {
    const buf = fs.readFileSync(file, 'utf8')
    return buf.slice(-maxChars)
  } catch {
    return ''
  }
}

/** Run `npm run build` into a log file. Returns { ok, durationMs, logFile }. */
export function runBuild(logFile) {
  ensureDir(path.dirname(logFile))
  const fd = fs.openSync(logFile, 'w')
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }
  delete env.FUGUANG_DATA_DIR
  const t0 = Date.now()
  const [cmd, args] = WIN
    ? [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm run build']]
    : ['/bin/sh', ['-c', 'npm run build']]
  const r = spawnSync(cmd, args, {
    cwd: REPO_ROOT,
    stdio: ['ignore', fd, fd],
    env,
    windowsHide: true,
    timeout: 420000,
  })
  fs.closeSync(fd)
  return { ok: r.status === 0, status: r.status, durationMs: Date.now() - t0, logFile }
}

/**
 * Start an isolated `next start` on `port` with its own FUGUANG_DATA_DIR.
 * If a healthy fuguang server already listens on the port, reuse it (external) and do not stop it.
 */
export async function startServer({ port, dataDir, logFile, reuseExisting = false, verifyPages = ['/', '/explore'] }) {
  const base = `http://127.0.0.1:${port}`
  const existing = await health(base)
  if (existing && existing.service === 'fuguang') {
    if (reuseExisting) return { base, port, external: true, child: null, stop: async () => {} }
    throw new Error(`stale fuguang server already listening on ${port} (pid not owned by this runner); free the port before starting a fresh server`)
  }
  if (await portInUse(port)) {
    throw new Error(`port ${port} is in use by a non-fuguang process`)
  }
  if (!fs.existsSync(path.join(REPO_ROOT, '.next', 'BUILD_ID'))) {
    throw new Error('missing .next/BUILD_ID - run `npm run build` first')
  }
  ensureDir(dataDir)
  ensureDir(path.dirname(logFile))
  const outFd = fs.openSync(logFile, 'a')
  const nextBin = path.join(REPO_ROOT, 'node_modules', 'next', 'dist', 'bin', 'next')
  const env = { ...process.env, FUGUANG_DATA_DIR: dataDir, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' }
  const child = spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
    cwd: REPO_ROOT,
    env,
    stdio: ['ignore', outFd, outFd],
    windowsHide: true,
  })
  let exited = false
  let exitCode = null
  child.on('exit', code => {
    exited = true
    exitCode = code
  })
  let stopped = false
  const stop = async () => {
    if (stopped) return
    stopped = true
    try {
      fs.closeSync(outFd)
    } catch {}
    if (!exited) {
      if (WIN) {
        killPid(child.pid)
      } else {
        try {
          child.kill('SIGTERM')
        } catch {}
        const deadline = Date.now() + 3000
        while (!exited && Date.now() < deadline) await sleep(100)
        if (!exited) {
          try {
            child.kill('SIGKILL')
          } catch {}
        }
      }
    }
    await waitUntil(async () => !(await portInUse(port)), { timeout: 15000, interval: 250, label: `port ${port} release` }).catch(() => {})
  }
  try {
    await waitUntil(
      async () => {
        if (exited) return false
        const h = await health(base)
        return !!(h && h.service === 'fuguang')
      },
      { timeout: 45000, interval: 400, label: `fuguang server on ${port}` },
    )
  } catch (e) {
    await stop()
    throw new Error(`${e.message}; exitCode=${exitCode}; log tail:\n${tailFile(logFile, 2500)}`)
  }
  try {
    const servedAssets = await verifyServedBuild(base, verifyPages)
    return { base, port, external: false, child, stop, servedAssets }
  } catch (e) {
    await stop()
    throw new Error(`server on ${port} is not serving the fresh build: ${e.message}`)
  }
}

export function chromeAvailable() {
  return fs.existsSync(CHROME_PATH)
}

export function relArtifact(file) {
  const rel = path.relative(REPO_ROOT, file).split(path.sep).join('/')
  return rel
}

export function slugify(s) {
  return String(s)
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
}

// ---------------------------------------------------------------------------
// Result recorder
// ---------------------------------------------------------------------------
export class Suite {
  constructor(id, title) {
    this.id = id
    this.title = title
    this.startedAt = new Date().toISOString()
    this.finishedAt = null
    this.checks = []
    this.notes = []
  }

  note(text) {
    this.notes.push(String(text))
  }

  _log(c) {
    const mark = c.status === 'PASS' ? 'PASS' : c.status === 'SKIP' ? 'SKIP' : 'FAIL'
    console.log(`  [${mark}] ${c.id} ${c.title}${c.durationMs != null ? ` (${c.durationMs}ms)` : ''}`)
    if (c.status === 'FAIL') console.log(`         -> ${String(c.error || '').split('\n')[0].slice(0, 300)}`)
  }

  /** Run a check. fn may return a details object (stored). Throws => FAIL. */
  async check(id, title, fn) {
    const c = { id, title, status: 'PASS', durationMs: 0, error: null, details: null, evidence: [] }
    const t0 = Date.now()
    try {
      const r = await fn()
      if (r === false) throw new Error('assertion returned false')
      if (r && typeof r === 'object') {
        if (r.pass === false) throw new Error(r.error || 'assertion failed')
        c.details = r.details ?? (Object.keys(r).length ? r : null)
        if (Array.isArray(r.evidence)) c.evidence = r.evidence
      }
    } catch (e) {
      c.status = 'FAIL'
      c.error = String((e && e.stack) || e).slice(0, 5000)
    }
    c.durationMs = Date.now() - t0
    this.checks.push(c)
    this._log(c)
    return c
  }

  skip(id, title, reason) {
    const c = { id, title, status: 'SKIP', durationMs: 0, error: reason, details: null, evidence: [] }
    this.checks.push(c)
    this._log(c)
    return c
  }

  finish() {
    this.finishedAt = new Date().toISOString()
    return this.toJSON()
  }

  toJSON() {
    const n = { pass: 0, fail: 0, skip: 0 }
    for (const c of this.checks) n[c.status === 'PASS' ? 'pass' : c.status === 'FAIL' ? 'fail' : 'skip']++
    return {
      id: this.id,
      title: this.title,
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
      summary: n,
      notes: this.notes,
      checks: this.checks,
    }
  }
}

export function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT: ' + msg)
}

export function assertEqual(actual, expected, msg = '') {
  if (actual !== expected) {
    throw new Error(`ASSERT ${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  }
}

export function assertDeepEqual(actual, expected, msg = '') {
  const a = JSON.stringify(actual)
  const b = JSON.stringify(expected)
  if (a !== b) throw new Error(`ASSERT ${msg}: expected ${b}, got ${a}`)
}

export function assertIncludes(hay, needle, msg = '') {
  if (!String(hay).includes(needle)) {
    throw new Error(`ASSERT ${msg}: expected to include ${JSON.stringify(needle)}; got ${JSON.stringify(String(hay).slice(0, 500))}`)
  }
}

// ---------------------------------------------------------------------------
// Browser helpers
// ---------------------------------------------------------------------------
export async function launchBrowser() {
  if (!chromeAvailable()) throw new Error(`Chrome not found at ${CHROME_PATH}`)
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
  })
  return browser
}

/** Attach console/pageerror/requestfailed collectors to a page. */
export function attachDiagnostics(page) {
  const diag = { consoleErrors: [], pageErrors: [], failedRequests: [], badResponses: [] }
  page.on('console', msg => {
    if (msg.type() === 'error') diag.consoleErrors.push({ text: msg.text(), location: msg.location() })
  })
  page.on('pageerror', err => {
    diag.pageErrors.push({ message: String(err && err.message ? err.message : err), stack: String(err && err.stack || '').slice(0, 1500) })
  })
  page.on('requestfailed', req => {
    const f = req.failure()
    diag.failedRequests.push({ url: req.url(), method: req.method(), reason: f ? f.errorText : 'unknown', resourceType: req.resourceType() })
  })
  page.on('response', res => {
    if (res.status() >= 400) diag.badResponses.push({ url: res.url(), status: res.status() })
  })
  return diag
}

/** Filter known-benign noise: none expected in production build. Keeps everything by default. */
export function meaningfulConsoleErrors(diag) {
  const ignoreRes = /\/favicon\.ico(?:\?|$)/ // favicon 404 is still reported, but tracked separately as non-blocking
  const errors = diag.consoleErrors.filter(e => {
    const loc = e.location && e.location.url ? e.location.url : ''
    if (ignoreRes.test(loc) && /favicon/i.test(e.text)) return false
    return true
  })
  const bad = diag.badResponses.filter(r => !ignoreRes.test(r.url))
  const failed = diag.failedRequests.filter(r => r.resourceType !== 'image' || !/ERR_ABORTED/.test(r.reason))
  return { consoleErrors: errors, pageErrors: diag.pageErrors, failedRequests: failed, badResponses: bad }
}

/** Wait for fonts + images in viewport to settle (best effort). */
export async function settle(page, timeout = 8000) {
  try {
    await page.waitForLoadState('networkidle', { timeout })
  } catch {}
  try {
    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) await document.fonts.ready
      const imgs = Array.from(document.images).filter(img => img.getBoundingClientRect().top < innerHeight * 2)
      await Promise.all(
        imgs.map(
          img =>
            new Promise(res => {
              if (img.complete) return res()
              const t = setTimeout(res, 2500)
              img.addEventListener('load', () => { clearTimeout(t); res() }, { once: true })
              img.addEventListener('error', () => { clearTimeout(t); res() }, { once: true })
            }),
        ),
      )
    })
  } catch {}
}

export async function shot(page, name, opts = {}) {
  ensureDir(SHOTS_DIR)
  const file = path.join(SHOTS_DIR, `${slugify(name)}.png`)
  await page.screenshot({ path: file, fullPage: opts.fullPage === true, animations: 'disabled', timeout: 20000 })
  return relArtifact(file)
}

// ---------------------------------------------------------------------------
// HTTP cookie jar (minimal, for API tests)
// ---------------------------------------------------------------------------
export class CookieJar {
  constructor() {
    this.cookies = new Map()
  }
  storeFrom(res) {
    const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
    for (const raw of list) {
      const [pair, ...attrs] = raw.split(';')
      const idx = pair.indexOf('=')
      if (idx < 0) continue
      const name = pair.slice(0, idx).trim()
      const value = pair.slice(idx + 1).trim()
      const parsed = { raw, name, value, attrs: {} }
      for (const a of attrs) {
        const i = a.indexOf('=')
        if (i < 0) parsed.attrs[a.trim().toLowerCase()] = true
        else parsed.attrs[a.slice(0, i).trim().toLowerCase()] = a.slice(i + 1).trim()
      }
      // Very small jar: ignore expiry/domain; tests never wait a year.
      if (parsed.attrs['max-age'] === '0') this.cookies.delete(name)
      else this.cookies.set(name, parsed)
    }
    return list
  }
  header() {
    return Array.from(this.cookies.values())
      .map(c => `${c.name}=${c.value}`)
      .join('; ')
  }
  async fetch(url, init = {}) {
    const headers = { ...(init.headers || {}) }
    const h = this.header()
    if (h) headers.cookie = headers.cookie ? `${headers.cookie}; ${h}` : h
    const res = await fetch(url, { ...init, headers, redirect: 'manual' })
    this.storeFrom(res)
    return res
  }
  async json(url, init = {}) {
    const res = await this.fetch(url, init)
    let body = null
    const text = await res.text()
    try {
      body = JSON.parse(text)
    } catch {
      body = text
    }
    return { status: res.status, headers: res.headers, body, text }
  }
}
