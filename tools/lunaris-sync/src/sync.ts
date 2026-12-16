/**
 * Lunaris beta sync CLI.
 *
 * Usage: bun tools/lunaris-sync/src/sync.ts [--refresh]
 *
 * Diffs the newest beta dataset (Show Unreleased ON, e.g. 7.3.50) against
 * the live release (e.g. 7.3.0):
 * - entities only in beta        -> added, labelled `beta`
 * - existing entities whose detail payload changed
 *                                 -> patched, labelled `beta-modified`
 * Coefficients are classified from Chinese descriptions with English as
 * cross-check. Output: data/beta-overlay.json + data/sync-report.md.
 * Responses are cached under .cache/ so re-runs are cheap and polite.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  fetchJson,
  fetchRosterSnapshot,
  liveVersionOf,
  urls,
  type VersionInfo,
} from './lunaris'
import {
  buildRosterReport,
  normalizeKit,
  saveRosterSnapshot,
} from './domain/ingest'
import {
  normalizeCharacter,
  normalizeWeaponOrArtifact,
} from './normalize'
import { validateEntity } from './overlay'
import type { GameEntity, SyncReport } from './types'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const cacheDir = join(root, '.cache')
const refresh = process.argv.includes('--refresh')
const withSnapshot = process.argv.includes('--snapshot')
const withDomainReport = process.argv.includes('--domain-report')

async function cachedJson(url: string): Promise<any> {
  const file = join(
    cacheDir,
    createHash('sha256').update(url).digest('hex').slice(0, 24) + '.json'
  )
  if (!refresh) {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch {
      /* cache miss */
    }
  }
  let data: unknown
  try {
    data = await fetchJson(url)
  } catch (err) {
    // Some entities have no detail in a given language/version (e.g.
    // Traveler variants); treat as missing instead of failing the sync.
    if (err instanceof Error && err.message.startsWith('HTTP 404')) return undefined
    throw err
  }
  await mkdir(cacheDir, { recursive: true })
  await writeFile(file, JSON.stringify(data))
  return data
}

async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    })
  )
  return out
}

/** Parts of a character detail that matter for modeling. */
function characterFingerprint(detail: any): string {
  const constellations: Record<string, unknown> = {}
  for (const k of ['const1', 'const2', 'const3', 'const4', 'const5', 'const6']) {
    constellations[k] = detail?.constellations?.[k]
  }
  return JSON.stringify({
    attributes: detail?.info?.attributes,
    skills: detail?.skills,
    passives: detail?.passives,
    constellations,
  })
}

function constellationAnomaly(id: string, detail: any): string | undefined {
  const extra = Object.keys(detail?.constellations ?? {}).filter(
    (k) => !/^const[1-6]$/.test(k)
  )
  return extra.length
    ? `character ${id}: beta payload has stray constellation keys ${extra.join(', ')} (ignored; likely upstream data contamination)`
    : undefined
}

async function main() {
  const info = (await cachedJson(urls.version())) as VersionInfo
  const betaVersion = info.version
  const liveVersion = liveVersionOf(info)
  console.log(
    `Lunaris data ${betaVersion} (upcoming ${info.upcoming ?? '?'}) vs live ${liveVersion}`
  )

  const warnings: string[] = []
  const errors: string[] = []
  const entities: GameEntity[] = []
  let unchanged = 0

  // --- Characters: full detail diff (this is where old characters get
  // patched by beta changes, not just new ones added). ---
  const [betaChars, liveChars] = await Promise.all([
    cachedJson(urls.list(betaVersion, 'char')),
    cachedJson(urls.list(liveVersion, 'char')),
  ])
  const charIds = Object.keys(betaChars)
  const charResults = await mapPool(charIds, 4, async (id) => {
    const isNew = !(id in liveChars)
    const [betaEn, betaChs, liveEn] = await Promise.all([
      cachedJson(urls.detail(betaVersion, 'en', 'char', id)),
      cachedJson(urls.detail(betaVersion, 'chs', 'char', id)),
      isNew
        ? Promise.resolve(undefined)
        : cachedJson(urls.detail(liveVersion, 'en', 'char', id)),
    ])
    const anomaly = constellationAnomaly(id, betaEn)
    if (anomaly) warnings.push(anomaly)
    if (!isNew && characterFingerprint(betaEn) === characterFingerprint(liveEn)) {
      return undefined
    }
    return normalizeCharacter(
      id,
      betaChars[id],
      betaEn,
      betaChs,
      isNew ? 'beta' : 'beta-modified',
      betaVersion,
      liveVersion
    )
  })
  for (const e of charResults) {
    if (e) entities.push(e)
    else unchanged++
  }

  // --- Weapons: list diff, detail for added/changed. ---
  // NOTE: a weapon whose list entry is unchanged but whose detail
  // payload changed in beta would be missed here (262 weapons make a
  // full detail diff expensive); artifacts below do the full diff.
  for (const kind of ['weapon'] as const) {
    const [betaList, liveList] = await Promise.all([
      cachedJson(urls.list(betaVersion, kind)),
      cachedJson(urls.list(liveVersion, kind)),
    ])
    const changedIds = Object.keys(betaList).filter(
      (id) =>
        !(id in liveList) ||
        JSON.stringify(betaList[id]) !== JSON.stringify(liveList[id])
    )
    unchanged += Object.keys(betaList).length - changedIds.length
    const results = await mapPool(changedIds, 4, async (id) => {
      const [en, chs] = await Promise.all([
        cachedJson(urls.detail(betaVersion, 'en', kind, id)),
        cachedJson(urls.detail(betaVersion, 'chs', kind, id)),
      ])
      return normalizeWeaponOrArtifact(
        id,
        kind,
        betaList[id],
        en,
        chs,
        id in liveList ? 'beta-modified' : 'beta',
        betaVersion,
        liveVersion
      )
    })
    entities.push(...results)
  }

  // --- Artifacts: full detail diff. ---
  // The artifact list can be identical between beta and live while a
  // set's detail payload gains a beta effect (Empyrean Sojourn 15050 in
  // 7.3.50: list unchanged, 4pc gained the Enlightened team buff), so
  // list-diff alone silently misses beta-modified sets. 68 sets make
  // the full EN detail diff cheap; CHS is fetched only for changed sets.
  {
    const [betaList, liveList] = await Promise.all([
      cachedJson(urls.list(betaVersion, 'artifact')),
      cachedJson(urls.list(liveVersion, 'artifact')),
    ])
    const results = await mapPool(Object.keys(betaList), 4, async (id) => {
      const isNew = !(id in liveList)
      const [betaEn, liveEn] = await Promise.all([
        cachedJson(urls.detail(betaVersion, 'en', 'artifact', id)),
        isNew
          ? Promise.resolve(undefined)
          : cachedJson(urls.detail(liveVersion, 'en', 'artifact', id)),
      ])
      if (
        !isNew &&
        JSON.stringify(betaEn) === JSON.stringify(liveEn) &&
        JSON.stringify(betaList[id]) === JSON.stringify(liveList[id])
      ) {
        return undefined
      }
      const chs = await cachedJson(
        urls.detail(betaVersion, 'chs', 'artifact', id)
      )
      return normalizeWeaponOrArtifact(
        id,
        'artifact',
        betaList[id],
        betaEn,
        chs,
        isNew ? 'beta' : 'beta-modified',
        betaVersion,
        liveVersion
      )
    })
    for (const e of results) {
      if (e) entities.push(e)
      else unchanged++
    }
  }

  for (const e of entities) {
    errors.push(...validateEntity(e))
    for (const c of e.coefficients) {
      if (c.type === 'unknown') {
        warnings.push(
          `${e.kind} ${e.id} ${e.name} (${e.nameZh ?? ''}): unclassified ` +
            `[${c.matchedTemplate}] "${c.textZh ?? c.textEn ?? ''}"`
        )
      }
    }
  }

  const report: SyncReport = {
    dataVersion: betaVersion,
    liveVersion,
    unreleased: true,
    fetchedAt: new Date().toISOString(),
    counts: {
      added: entities.filter((e) => e.status === 'beta').length,
      modified: entities.filter((e) => e.status === 'beta-modified').length,
      unchanged,
    },
    warnings,
    errors,
  }

  await mkdir(join(root, 'data'), { recursive: true })
  await writeFile(
    join(root, 'data', 'beta-overlay.json'),
    JSON.stringify({ report, entities }, null, 2)
  )
  const lines = [
    `# Lunaris beta sync report`,
    ``,
    `- Data version (Unreleased ON): **${betaVersion}** (upcoming ${info.upcoming ?? '?'})`,
    `- Live version: **${liveVersion}**`,
    `- Fetched: ${report.fetchedAt}`,
    `- Added (beta): ${report.counts.added} · Modified existing (beta-modified): ${report.counts.modified} · Unchanged: ${report.counts.unchanged}`,
    ``,
    `## Entities`,
    ``,
    ...entities.map(
      (e) =>
        `- [${e.status}] ${e.kind} ${e.id} ${e.name} (${e.nameZh ?? ''}) — ${e.coefficients.length} coefficients`
    ),
    ``,
    `## Warnings (unclassified / ZH-EN conflict — review before modeling)`,
    ``,
    ...(warnings.length ? warnings.map((w) => `- ${w}`) : ['- none']),
    ``,
    `## Errors`,
    ``,
    ...(errors.length ? errors.map((e) => `- ${e}`) : ['- none']),
    ``,
  ]
  await writeFile(join(root, 'data', 'sync-report.md'), lines.join('\n'))
  console.log(
    `added=${report.counts.added} modified=${report.counts.modified} ` +
      `unchanged=${unchanged} warnings=${warnings.length} errors=${errors.length}`
  )
  console.log('wrote data/beta-overlay.json and data/sync-report.md')

  if (withSnapshot || withDomainReport) {
    const enSnap = await fetchRosterSnapshot(betaVersion, 'en', cachedJson)
    const chsSnap = await fetchRosterSnapshot(betaVersion, 'chs', cachedJson)
    if (withSnapshot) {
      const snapDir = join(root, 'data', 'snapshots')
      await saveRosterSnapshot(enSnap, snapDir)
      await saveRosterSnapshot(chsSnap, snapDir)
      console.log(`wrote raw snapshots under data/snapshots/${betaVersion}/`)
    }
    if (withDomainReport) {
      const drafts = Object.keys(enSnap.charList).map((id) =>
        normalizeKit(id, enSnap, chsSnap)
      )
      const domainReport = buildRosterReport(drafts)
      await writeFile(
        join(root, 'data', 'domain-roster-report.json'),
        JSON.stringify(domainReport, null, 2)
      )
      console.log(
        `domain-report: chars=${domainReport.totalCharacters} ` +
          `abilities=${domainReport.totalAbilities} hits=${domainReport.totalHits} ` +
          `unresolved=${domainReport.totalUnresolvedDescriptions}`
      )
    }
  }

  if (errors.length) process.exitCode = 1
}

await main()
