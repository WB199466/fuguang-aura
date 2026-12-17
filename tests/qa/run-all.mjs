// Full QA runner: builds (optional), starts an isolated product server, runs API + browser suites, writes artifacts.
//
// Usage (from site/):
//   node tests/qa/run-all.mjs                 # use existing .next build; isolated server on 3199
//   node tests/qa/run-all.mjs --build         # npm run build first
//   node tests/qa/run-all.mjs --port=3198     # custom isolated port
//   node tests/qa/run-all.mjs --suites=api,gate
//   node tests/qa/run-all.mjs --base=http://127.0.0.1:3100  # reuse external server (no reset/restart)
import fs from 'node:fs'
import path from 'node:path'
import {
  ARTIFACTS_DIR,
  QA_DIR,
  REPO_ROOT,
  Suite,
  assertBuildUnchanged,
  buildStamp,
  cleanDir,
  ensureDir,
  freePort,
  launchBrowser,
  relArtifact,
  runBuild,
  startServer,
} from './lib/harness.mjs'

const argv = process.argv.slice(2)
const flag = name => argv.includes(`--${name}`)
const opt = (name, dflt) => {
  const hit = argv.find(a => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : dflt
}

const PORT = Number(opt('port', process.env.QA_PORT || '3199'))
const EXTERNAL_BASE = opt('base', process.env.QA_BASE_URL || '')
const ONLY = opt('suites', '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean)
const want = id => ONLY.length === 0 || ONLY.includes(id)
const DO_BUILD = flag('build')
const SKIP_BUILD = flag('no-build')

const RESULTS_FILE = path.join(ARTIFACTS_DIR, 'qa-results.json')
const RUN_LOG = path.join(ARTIFACTS_DIR, 'runner.log')
const BUILD_LOG = path.join(ARTIFACTS_DIR, 'build.log')

let logStream = null
function log(...args) {
  const line = args.join(' ')
  console.log(line)
  try {
    if (logStream) logStream.write(line + '\n')
  } catch {}
}

function writeResults(all) {
  ensureDir(ARTIFACTS_DIR)
  const payload = {
    meta: {
      generatedAt: new Date().toISOString(),
      base: EXTERNAL_BASE || `http://127.0.0.1:${PORT}`,
      node: process.version,
      platform: process.platform,
      build: BUILD_INFO,
    },
    suites: all,
    totals: totalize(all),
  }
  fs.writeFileSync(RESULTS_FILE, JSON.stringify(payload, null, 2))
  return payload
}

function totalize(all) {
  const t = { pass: 0, fail: 0, skip: 0 }
  for (const s of all) {
    for (const c of s.checks) t[c.status === 'PASS' ? 'pass' : c.status === 'FAIL' ? 'fail' : 'skip']++
  }
  return t
}

let BUILD_INFO = null
let BUILD_GUARD = null

async function main() {
  ensureDir(ARTIFACTS_DIR)
  logStream = fs.createWriteStream(RUN_LOG, { flags: 'w' })
  log(`\n=== 浮光宇宙 V2 QA run ${new Date().toISOString()} ===`)
  log(`repo: ${REPO_ROOT}`)
  if (!EXTERNAL_BASE) {
    const killed = await freePort(PORT)
    if (killed.length) log(`[preflight] freed QA port ${PORT} (killed pid ${killed.join(', ')})`)
  }

  // 1) build (optional / auto if missing)
  const buildId = path.join(REPO_ROOT, '.next', 'BUILD_ID')
  if (DO_BUILD || (!SKIP_BUILD && !fs.existsSync(buildId))) {
    log('\n[build] npm run build ...')
    const b = runBuild(BUILD_LOG)
    BUILD_INFO = { ran: true, ok: b.ok, status: b.status, durationMs: b.durationMs, log: relArtifact(BUILD_LOG) }
    log(`[build] ${b.ok ? 'OK' : 'FAILED'} in ${b.durationMs}ms`)
    if (!b.ok) {
      log(`[build] tail:\n${fs.readFileSync(BUILD_LOG, 'utf8').slice(-3000)}`)
      if (want('api') || want('gate') || want('explore') || want('v03') || want('wallpaper') || want('responsive') || want('a11y') || want('seo')) {
        throw new Error('next build failed; browser/API tests cannot run. See tests/artifacts/build.log')
      }
    }
  } else {
    BUILD_INFO = { ran: false, buildId: fs.existsSync(buildId) ? fs.readFileSync(buildId, 'utf8').trim() : null }
  }
  BUILD_GUARD = buildStamp()
  log(`[build] guard: buildId=${BUILD_GUARD.id} mtime=${new Date(BUILD_GUARD.mtimeMs).toISOString()}`)

  const suites = []
  const browser = await launchBrowser()
  let external = !!EXTERNAL_BASE
  try {
    // 2) API phase (fresh data dir, own server, includes restart-persistence)
    if (want('api')) {
      log('\n--- phase: api ---')
      let srv
      if (external) {
        srv = { base: EXTERNAL_BASE, stop: async () => {} }
      } else {
        const killed = await freePort(PORT)
        if (killed.length) log(`[preflight:api] freed QA port ${PORT} (killed pid ${killed.join(', ')})`)
        const dataDir = path.join(ARTIFACTS_DIR, 'qa-data-api')
        cleanDir(dataDir)
        srv = await startServer({ port: PORT, dataDir, logFile: path.join(ARTIFACTS_DIR, 'server-api.log') })
        assertBuildUnchanged(BUILD_GUARD, 'after api server start')
        log(`[server:api] fresh pid=${srv.child && srv.child.pid} servedAssets=${srv.servedAssets}`)
      }
      try {
        const { runApiSuite } = await import('./api.suite.mjs')
        const restart = external
          ? undefined
          : async () => {
              await srv.stop()
              srv = await startServer({ port: PORT, dataDir: path.join(ARTIFACTS_DIR, 'qa-data-api'), logFile: path.join(ARTIFACTS_DIR, 'server-api.log') })
            }
        const res = await runApiSuite({ base: srv.base, dataDir: path.join(ARTIFACTS_DIR, 'qa-data-api'), restart, root: REPO_ROOT })
        suites.push(res)
        writeResults(suites)
      } finally {
        await srv.stop()
      }
    }

    // 3) UI phase (fresh data dir, own server)
    const uiSuites = ['gate', 'explore', 'v03', 'wallpaper', 'responsive', 'a11y', 'seo'].filter(want)
    if (uiSuites.length) {
      log('\n--- phase: ui ---')
      let srv
      if (external) {
        srv = { base: EXTERNAL_BASE, stop: async () => {} }
      } else {
        const killed = await freePort(PORT)
        if (killed.length) log(`[preflight:ui] freed QA port ${PORT} (killed pid ${killed.join(', ')})`)
        const dataDir = path.join(ARTIFACTS_DIR, 'qa-data-ui')
        cleanDir(dataDir)
        srv = await startServer({ port: PORT, dataDir, logFile: path.join(ARTIFACTS_DIR, 'server-ui.log') })
        assertBuildUnchanged(BUILD_GUARD, 'after ui server start')
        log(`[server:ui] fresh pid=${srv.child && srv.child.pid} servedAssets=${srv.servedAssets}`)
      }
      try {
        const ctx = { base: srv.base, browser, dataDir: path.join(ARTIFACTS_DIR, 'qa-data-ui'), root: REPO_ROOT, artifactsDir: ARTIFACTS_DIR }
        if (want('gate')) {
          log('\n--- suite: gate ---')
          assertBuildUnchanged(BUILD_GUARD, 'before gate')
          const { runGateSuite } = await import('./gate.suite.mjs')
          suites.push(await runGateSuite(ctx))
          writeResults(suites)
          assertBuildUnchanged(BUILD_GUARD, 'after gate')
        }
        if (want('explore')) {
          log('\n--- suite: explore ---')
          assertBuildUnchanged(BUILD_GUARD, 'before explore')
          const { runExploreSuite } = await import('./explore.suite.mjs')
          suites.push(await runExploreSuite(ctx))
          writeResults(suites)
          assertBuildUnchanged(BUILD_GUARD, 'after explore')
        }
        if (want('v03')) {
          log('\n--- suite: v03 ---')
          assertBuildUnchanged(BUILD_GUARD, 'before v03')
          const { runV03Suite } = await import('./v03.suite.mjs')
          suites.push(await runV03Suite(ctx))
          writeResults(suites)
          assertBuildUnchanged(BUILD_GUARD, 'after v03')
        }
        if (want('wallpaper')) {
          log('\n--- suite: wallpaper ---')
          assertBuildUnchanged(BUILD_GUARD, 'before wallpaper')
          const { runWallpaperSuite } = await import('./wallpaper.suite.mjs')
          suites.push(await runWallpaperSuite(ctx))
          writeResults(suites)
          assertBuildUnchanged(BUILD_GUARD, 'after wallpaper')
        }
        if (want('responsive')) {
          log('\n--- suite: responsive ---')
          assertBuildUnchanged(BUILD_GUARD, 'before responsive')
          const { runResponsiveSuite } = await import('./responsive.suite.mjs')
          suites.push(await runResponsiveSuite(ctx))
          writeResults(suites)
          assertBuildUnchanged(BUILD_GUARD, 'after responsive')
        }
        if (want('a11y')) {
          log('\n--- suite: a11y ---')
          assertBuildUnchanged(BUILD_GUARD, 'before a11y')
          const { runA11ySuite } = await import('./a11y.suite.mjs')
          suites.push(await runA11ySuite(ctx))
          writeResults(suites)
          assertBuildUnchanged(BUILD_GUARD, 'after a11y')
        }
        if (want('seo')) {
          log('\n--- suite: seo ---')
          assertBuildUnchanged(BUILD_GUARD, 'before seo')
          const { runSeoSuite } = await import('./seo.suite.mjs')
          suites.push(await runSeoSuite(ctx))
          writeResults(suites)
          assertBuildUnchanged(BUILD_GUARD, 'after seo')
        }
      } finally {
        await srv.stop()
      }
    }
  } finally {
    await browser.close().catch(() => {})
  }

  const payload = writeResults(suites)
  log('\n================ SUMMARY ================')
  for (const s of suites) {
    log(`${s.id.padEnd(10)} pass=${String(s.summary.pass).padStart(3)} fail=${String(s.summary.fail).padStart(3)} skip=${String(s.summary.skip).padStart(3)}  ${s.title}`)
    for (const c of s.checks.filter(x => x.status === 'FAIL')) log(`   FAIL ${c.id} ${c.title}\n        ${String(c.error || '').split('\n').slice(0, 3).join('\n        ')}`)
  }
  log(`TOTAL pass=${payload.totals.pass} fail=${payload.totals.fail} skip=${payload.totals.skip}`)
  log(`results: ${relArtifact(RESULTS_FILE)}`)
  log('=========================================')
  if (logStream) logStream.end()
  process.exitCode = payload.totals.fail > 0 ? 1 : 0
}

main().catch(async e => {
  log(`\nRUNNER ERROR: ${e && e.stack ? e.stack : e}`)
  try {
    if (logStream) logStream.end()
  } catch {}
  process.exitCode = 2
})
