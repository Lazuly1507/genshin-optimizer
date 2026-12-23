#!/usr/bin/env node
/**
 * M0a gate for `apps/gi-frontend` (Pando, the main system — see the
 * architecture rules in the root AGENTS.md). One command, hard failures:
 *
 *   node tools/ci/check-gi-frontend.mjs [--skip-build] [--skip-regen]
 *
 * 1. Self-test: the pure checkers below are exercised against fixtures,
 *    including a bundle that DOES contain `libs/gi/sheets`, so a green
 *    gate cannot mean "the checker never matches anything".
 * 2. Generated-file staleness: really re-run `gi-formula:gen-file`
 *    (which rebuilds `meta.ts` and `formulaCatalog.ts` from the formula
 *    `entries`, `*_gen` data included) and fail if either file changes
 *    by one byte. The originals are always restored, so the gate never
 *    leaves the tree dirty. `--exclude-task-dependencies` skips
 *    `gi-stats:gen-file`, which needs the GenshinData submodule and
 *    would rewrite `allStat_gen.json`; this check therefore proves
 *    meta/catalog match the `*_gen` data as committed, not that the
 *    committed `*_gen` data matches the game data.
 * 3. Build `gi-frontend`, then assert from the real sourcemaps that
 *    `libs/gi/sheets` contributes 0 modules (rule 1). A JS chunk with
 *    no sourcemap also fails — sheets could hide in it unchecked.
 * 4. `/optimize` first-load gzip budget (rule 7). First load is defined
 *    as: every JS/CSS referenced by `index.html`, plus every chunk
 *    whose sourcemap contains `libs/gi/pando-page-optimize`, plus their
 *    transitive static imports. Per-file gzip level 9, summed. The
 *    solver worker (fetched when optimizing, not on first paint) and
 *    the settings chunk are not counted.
 * 5. i18n key parity vi/chs vs en for every static namespace the
 *    bundle actually uses (detected from the bundled sources, so a new
 *    namespace is picked up automatically). Namespaces that were
 *    already incomplete upstream are pinned key-by-key in
 *    `i18n-baseline.json`: any NEW missing/extra key fails, fixing a
 *    baseline key only warns. Dynamic `char_*` / `weapon_*` /
 *    `artifact_*` candidate namespaces are not covered — they are
 *    fallback lookups, not `useTranslation('…')` literals.
 *
 * Exit code is non-zero if any check fails. `--skip-build` reuses the
 * existing `dist/apps/gi-frontend`; `--skip-regen` skips step 2. CI
 * runs neither.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

export const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const DIST = path.join(ROOT, 'dist/apps/gi-frontend')

/**
 * Measured 2026-12-20 on `easy/lunaris-beta` (39bec51a + M0a; the M0a
 * db fixes added 52 gzip bytes over 39bec51a's 829038), method in the
 * header: 7 files, per-file gzip 9. Expect small machine-to-machine
 * noise — the Vite config inlines `process.env` — which the +10% budget
 * absorbs: large enough for normal feature work in a phase, small
 * enough that pulling a sheets-sized dependency or inlining assets
 * fails loudly. When a phase legitimately grows first load past it,
 * update the baseline in the same commit and say why in the commit
 * message.
 */
export const GZIP_BASELINE_BYTES = 829090
export const GZIP_BUDGET_BYTES = Math.ceil((GZIP_BASELINE_BYTES * 11) / 10)

export const GENERATED_FILES = [
  'libs/gi/formula/src/meta.ts',
  'libs/gi/formula/src/formulaCatalog.ts',
]

/**
 * Generated-file content equality ignoring line endings only: a Windows
 * checkout may hold CRLF while regen writes LF (or vice versa). Any other
 * difference, even one character, still counts as stale.
 */
export function sameGeneratedContent(before, after) {
  const normalize = (buf) => buf.toString('utf8').replace(/\r\n/g, '\n')
  return normalize(before) === normalize(after)
}

const LOCALE_DIRS = [
  'libs/gi/localization/assets/locales',
  'libs/common/localization/assets/locales',
  'libs/gi/dm-localization/assets/locales',
  'libs/gi/silly-wisher-names/assets/locales',
]

/** Sourcemap `sources` entry -> repo-relative posix path, if it is ours. */
export function repoPathOfSource(source) {
  const clean = source.replace(/\\/g, '/').split('?')[0]
  const m = clean.match(/(?:^|\/)((?:libs|apps|tools)\/.+)$/)
  return m ? m[1] : undefined
}

/** All `libs/gi/sheets` modules in a list of sourcemap sources. */
export function sheetsModules(sources) {
  return sources
    .map(repoPathOfSource)
    .filter(
      (p) => p && (p === 'libs/gi/sheets' || p.startsWith('libs/gi/sheets/'))
    )
}

/** Static `./chunk.js` imports of a (minified) JS chunk. */
export function staticImports(code) {
  const out = new Set()
  for (const m of code.matchAll(
    /(?:^|[;\n}])\s*(?:import|export)(?:[^;"'\n]*?\bfrom\s*)?["']\.\/([^"']+)["']/g
  ))
    out.add(m[1])
  return [...out]
}

/** Flatten a locale JSON object to dotted leaf keys. */
export function flatKeys(obj, prefix = '', out = new Set()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) flatKeys(v, key, out)
    else out.add(key)
  }
  return out
}

/**
 * Compare one language against en, given the baseline of already-known
 * missing/extra keys. Returns only the regressions (and stale baseline
 * entries that have since been fixed).
 */
export function i18nRegressions(enKeys, langKeys, baseline = {}) {
  const missing = [...enKeys].filter((k) => !langKeys.has(k))
  const extra = [...langKeys].filter((k) => !enKeys.has(k))
  const knownMissing = new Set(baseline.missing ?? [])
  const knownExtra = new Set(baseline.extra ?? [])
  return {
    newMissing: missing.filter((k) => !knownMissing.has(k)).sort(),
    newExtra: extra.filter((k) => !knownExtra.has(k)).sort(),
    staleBaseline: [
      ...[...knownMissing].filter((k) => !missing.includes(k)),
      ...[...knownExtra].filter((k) => !extra.includes(k)),
    ].sort(),
    missing: missing.length,
    extra: extra.length,
  }
}

/** Static `useTranslation('ns')` / `useTranslation(['a','b'])` namespaces. */
export function translationNamespaces(code) {
  const out = new Set()
  for (const u of code.matchAll(
    /useTranslation\(\s*(\[[^\]]*\]|'[^']+'|"[^"]+")/g
  ))
    for (const q of u[1].matchAll(/'([^']+)'|"([^"]+)"/g)) out.add(q[1] ?? q[2])
  return [...out]
}

function run(args, label) {
  console.log(`\n$ ${label}`)
  const r = spawnSync(process.execPath, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, NX_DAEMON: 'false' },
  })
  return r.status === 0
}

const nx = (args) =>
  run(
    [path.join(ROOT, 'node_modules/nx/dist/bin/nx.js'), ...args],
    `nx ${args.join(' ')}`
  )

function checkRegen(failures) {
  const originals = new Map(
    GENERATED_FILES.map((f) => [f, readFileSync(path.join(ROOT, f))])
  )
  const ok = nx([
    'run',
    'gi-formula:gen-file',
    '--exclude-task-dependencies',
    // gen-file is cacheable in nx.json; a cache hit writes nothing and
    // would make a stale file look fresh.
    '--skip-nx-cache',
    '--output-style=static',
  ])
  const changed = []
  for (const [f, before] of originals) {
    const after = readFileSync(path.join(ROOT, f))
    if (!sameGeneratedContent(before, after))
      changed.push(`${f} (${before.length} -> ${after.length} bytes)`)
    writeFileSync(path.join(ROOT, f), before) // gate never dirties the tree
  }
  if (!ok) failures.push('regen: gi-formula:gen-file failed to run')
  else if (changed.length)
    failures.push(
      `regen: stale generated file(s), re-run gi-formula:gen-file and commit: ${changed.join(', ')}`
    )
  else
    console.log(
      `regen: ${GENERATED_FILES.join(' + ')} byte-identical after a real regen`
    )
}

/** Read the built bundle once: chunks, their sourcemap sources, index refs. */
function readBundle() {
  const assets = path.join(DIST, 'assets')
  const files = readdirSync(assets)
  const js = files.filter((f) => f.endsWith('.js'))
  const sources = new Map()
  for (const f of js) {
    const map = path.join(assets, `${f}.map`)
    sources.set(
      f,
      existsSync(map)
        ? (JSON.parse(readFileSync(map, 'utf8')).sources ?? [])
        : null
    )
  }
  const indexRefs = [
    ...readFileSync(path.join(DIST, 'index.html'), 'utf8').matchAll(
      /assets\/([A-Za-z0-9_.-]+\.(?:js|css))/g
    ),
  ].map((m) => m[1])
  return { assets, js, sources, indexRefs: [...new Set(indexRefs)] }
}

function checkSheets(bundle, failures) {
  let modules = 0
  const offenders = []
  for (const f of bundle.js) {
    const sources = bundle.sources.get(f)
    if (sources === null) {
      // The rolldown runtime is generated glue with no sources; anything
      // else without a map is uncheckable and therefore a failure.
      if (!f.startsWith('rolldown-runtime-'))
        failures.push(`sheets: chunk ${f} has no sourcemap, cannot verify`)
      continue
    }
    modules += sources.length
    for (const p of sheetsModules(sources)) offenders.push(`${f}: ${p}`)
  }
  if (offenders.length)
    failures.push(
      `sheets: ${offenders.length} libs/gi/sheets module(s) in gi-frontend:\n    ${offenders.slice(0, 20).join('\n    ')}`
    )
  else
    console.log(
      `sheets: 0 libs/gi/sheets modules across ${bundle.js.length} JS chunks (${modules} sourcemap sources)`
    )
}

function checkGzip(bundle, failures) {
  const optimizeChunks = bundle.js.filter((f) =>
    (bundle.sources.get(f) ?? []).some((s) =>
      repoPathOfSource(s)?.startsWith('libs/gi/pando-page-optimize/')
    )
  )
  if (!optimizeChunks.length) {
    failures.push('gzip: no chunk contains libs/gi/pando-page-optimize')
    return
  }
  const firstLoad = new Set([...bundle.indexRefs, ...optimizeChunks])
  const queue = [...firstLoad].filter((f) => f.endsWith('.js'))
  while (queue.length) {
    const f = queue.pop()
    for (const dep of staticImports(
      readFileSync(path.join(bundle.assets, f), 'utf8')
    ))
      if (!firstLoad.has(dep)) {
        firstLoad.add(dep)
        if (dep.endsWith('.js')) queue.push(dep)
      }
  }
  let total = 0
  const rows = []
  for (const f of [...firstLoad].sort()) {
    const raw = readFileSync(path.join(bundle.assets, f))
    const gz = gzipSync(raw, { level: 9 }).length
    total += gz
    rows.push(`    ${f}  raw ${raw.length}  gzip9 ${gz}`)
  }
  const delta = total - GZIP_BASELINE_BYTES
  const pct = ((delta / GZIP_BASELINE_BYTES) * 100).toFixed(2)
  console.log(
    `gzip: /optimize first load ${firstLoad.size} files, ${total} bytes gzip9 ` +
      `(baseline ${GZIP_BASELINE_BYTES}, delta ${delta >= 0 ? '+' : ''}${delta} / ${pct}%, budget ${GZIP_BUDGET_BYTES})`
  )
  console.log(rows.join('\n'))
  if (total > GZIP_BUDGET_BYTES)
    failures.push(
      `gzip: /optimize first load ${total} > budget ${GZIP_BUDGET_BYTES} (baseline ${GZIP_BASELINE_BYTES} +10%)`
    )
}

/** Heavy inline base64 data URIs in a JS chunk (M3a: assetsInlineLimit 0). */
export function heavyBase64(code) {
  return [
    ...code.matchAll(/data:[^;,]{0,60};base64,([A-Za-z0-9+/=]{1024,})/g),
  ].map((m) => m[1].length)
}

/**
 * M3a bundle hygiene over EVERY chunk (sheets=0 above already scanned
 * all chunks, not just /optimize): no heavy base64, no single JS chunk
 * over 800 KB gzip (lazy routes must stay lazy), solver worker chunk
 * under 60 KB gzip, and the shell (index.html refs) size reported.
 * `api.lunaris.moe` is reported, not gated: beta 7.3.50 icons in
 * `libs/gi/assets/src/gen` still point there (pre-M3, gen files).
 */
function checkBundleHygiene(bundle, failures) {
  let lunaris = 0
  for (const f of bundle.js) {
    const raw = readFileSync(path.join(bundle.assets, f))
    const code = raw.toString('utf8')
    const gz = gzipSync(raw, { level: 9 }).length
    lunaris += (code.match(/api\.lunaris\.moe/g) ?? []).length
    for (const n of heavyBase64(code))
      failures.push(`bundle: ${f} inlines a ${n}-char base64 data URI`)
    if (gz > 800_000)
      failures.push(`bundle: chunk ${f} ${gz} gzip > 800000 lazy-route cap`)
    if (/worker/i.test(f) && gz > 60_000)
      failures.push(`bundle: worker chunk ${f} ${gz} gzip > 60000`)
    console.log(`    chunk ${f} gzip9 ${gz}`)
  }
  const shell = bundle.indexRefs.reduce(
    (a, f) =>
      a +
      gzipSync(readFileSync(path.join(bundle.assets, f)), { level: 9 }).length,
    0
  )
  console.log(
    `bundle: shell (index.html refs) ${shell} gzip9, api.lunaris.moe refs ${lunaris} (beta gen icons, reported only)`
  )
}

function checkI18n(bundle, failures) {
  const baseline = JSON.parse(
    readFileSync(new URL('./i18n-baseline.json', import.meta.url), 'utf8')
  )
  const bundled = new Set()
  for (const sources of bundle.sources.values())
    for (const s of sources ?? []) {
      const p = repoPathOfSource(s)
      if (p && /\.tsx?$/.test(p)) bundled.add(p)
    }
  const namespaces = new Set()
  for (const p of bundled) {
    const file = path.join(ROOT, p)
    if (existsSync(file))
      for (const ns of translationNamespaces(readFileSync(file, 'utf8')))
        namespaces.add(ns)
  }
  console.log(
    `i18n: ${namespaces.size} static namespaces used by ${bundled.size} bundled ts/tsx sources`
  )
  for (const ns of [...namespaces].sort()) {
    const dir = LOCALE_DIRS.find((d) =>
      existsSync(path.join(ROOT, d, 'en', `${ns}.json`))
    )
    if (!dir) {
      failures.push(`i18n: namespace ${ns} has no en locale file`)
      continue
    }
    const keys = {}
    for (const lang of ['en', 'vi', 'chs']) {
      const f = path.join(ROOT, dir, lang, `${ns}.json`)
      keys[lang] = existsSync(f)
        ? flatKeys(JSON.parse(readFileSync(f, 'utf8')))
        : null
    }
    const summary = [`en ${keys.en.size}`]
    for (const lang of ['vi', 'chs']) {
      if (!keys[lang]) {
        failures.push(`i18n: ${ns} has no ${lang} locale file`)
        continue
      }
      const r = i18nRegressions(keys.en, keys[lang], baseline[ns]?.[lang])
      summary.push(
        `${lang} ${keys[lang].size}` +
          (r.missing || r.extra ? ` (baseline -${r.missing}/+${r.extra})` : '')
      )
      if (r.newMissing.length)
        failures.push(
          `i18n: ${ns} ${lang} missing new key(s): ${r.newMissing.join(', ')}`
        )
      if (r.newExtra.length)
        failures.push(
          `i18n: ${ns} ${lang} has key(s) en does not: ${r.newExtra.join(', ')}`
        )
      if (r.staleBaseline.length)
        console.log(
          `    note: ${ns} ${lang} baseline entries already fixed, prune i18n-baseline.json: ${r.staleBaseline.join(', ')}`
        )
    }
    console.log(`    ${ns}: ${summary.join(', ')}`)
  }
}

function main() {
  const args = process.argv.slice(2)
  const failures = []

  if (
    !run(
      ['--test', path.join(ROOT, 'tools/ci/check-gi-frontend.test.mjs')],
      'node --test tools/ci/check-gi-frontend.test.mjs'
    )
  )
    failures.push('self-test: gate checkers failed their own fixtures')

  if (!args.includes('--skip-regen')) checkRegen(failures)
  else console.log('\nregen: SKIPPED (--skip-regen)')

  let built = true
  if (!args.includes('--skip-build'))
    built = nx(['build', 'gi-frontend', '--output-style=static'])
  else console.log('\nbuild: SKIPPED (--skip-build), reusing dist')

  if (!built) failures.push('build: nx build gi-frontend failed')
  else if (!existsSync(path.join(DIST, 'index.html')))
    failures.push(`build: ${DIST}/index.html missing`)
  else {
    const bundle = readBundle()
    console.log('')
    checkSheets(bundle, failures)
    checkGzip(bundle, failures)
    checkBundleHygiene(bundle, failures)
    checkI18n(bundle, failures)
  }

  if (failures.length) {
    console.error(`\nGI-FRONTEND GATE FAILED (${failures.length}):`)
    for (const f of failures) console.error(`  - ${f}`)
    process.exit(1)
  }
  console.log('\nGI-FRONTEND GATE PASSED')
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
)
  main()
