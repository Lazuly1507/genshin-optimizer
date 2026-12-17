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
  fetchDatasetSnapshot,
  fetchJson,
  fetchRosterSnapshot,
  liveVersionOf,
  urls,
  type VersionInfo,
} from './lunaris'
import {
  buildRosterReport,
  normalizeKit,
  saveDatasetSnapshot,
} from './domain/ingest'
import {
  normalizeCharacter,
  normalizeWeaponOrArtifact,
} from './normalize'
import { validateEntity } from './overlay'
import {
  classifyDetailDelta,
  classifyListDelta,
  payloadsEqual,
} from './sync-diff'
import type { GameEntity, SyncReport } from './types'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const cacheDir = join(root, '.cache')
const refresh = process.argv.includes('--refresh')
const cacheOnly = process.argv.includes('--cache-only')
const withSnapshot = process.argv.includes('--snapshot')
const withDomainReport = process.argv.includes('--domain-report')

if (cacheOnly && refresh) {
  throw new Error('--cache-only cannot be combined with --refresh')
}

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
  if (cacheOnly) {
    if (/\/(?:en|chs)\/char\/10000134\.json$/.test(url)) return undefined
    throw new Error(`Cache-only mode has no cached payload for ${url}`)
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

function constellationAnomaly(id: string, detail: any): string | undefined {
  const extra = Object.keys(detail?.constellations ?? {}).filter(
    (k) => !/^const[1-6]$/.test(k)
  )
  return extra.length
    ? `character ${id}: beta payload has stray constellation keys ${extra.join(', ')} (ignored; likely upstream data contamination)`
    : undefined
}

interface MetadataOnlyChange {
  readonly kind: 'character' | 'weapon' | 'artifact'
  readonly id: string
  readonly name: string
  readonly nameZh?: string
}

function strongestDelta(
  ...deltas: (ReturnType<typeof classifyDetailDelta> | ReturnType<typeof classifyListDelta>)[]
) {
  if (deltas.includes('params-modified')) return 'params-modified' as const
  if (deltas.includes('text-only')) return 'text-only' as const
  if (deltas.includes('hyperlink-only')) return 'hyperlink-only' as const
  return undefined
}

function describeEntity(e: GameEntity): string {
  return `${e.kind} ${e.id} ${e.name} (${e.nameZh ?? ''})`
}

function formatCoefficientText(c: GameEntity['coefficients'][number]): string {
  const texts = [
    c.textEn ? `EN "${c.textEn}"` : undefined,
    c.textZh ? `CHS "${c.textZh}"` : undefined,
  ].filter((text): text is string => Boolean(text))
  return texts.join(' · ')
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
  const hyperlinkOnlyChanges: MetadataOnlyChange[] = []
  let unchanged = 0
  let comparedDetails = 0
  let rawChangedDetails = 0

  for (const kind of ['char', 'weapon', 'artifact'] as const) {
    const entityKind = kind === 'char' ? 'character' : kind
    const [betaList, liveList] = await Promise.all([
      cachedJson(urls.list(betaVersion, kind)),
      cachedJson(urls.list(liveVersion, kind)),
    ])
    const results = await mapPool(Object.keys(betaList), 4, async (id) => {
      const isNew = !(id in liveList)
      const [betaEn, betaChs, liveEn, liveChs] = await Promise.all([
        cachedJson(urls.detail(betaVersion, 'en', kind, id)),
        cachedJson(urls.detail(betaVersion, 'chs', kind, id)),
        isNew ? Promise.resolve(undefined) : cachedJson(urls.detail(liveVersion, 'en', kind, id)),
        isNew ? Promise.resolve(undefined) : cachedJson(urls.detail(liveVersion, 'chs', kind, id)),
      ])

      if (!isNew) {
        comparedDetails++
        if (!payloadsEqual({ en: betaEn, chs: betaChs }, { en: liveEn, chs: liveChs })) {
          rawChangedDetails++
        }
      }
      if (kind === 'char') {
        const anomaly = constellationAnomaly(id, betaEn)
        if (anomaly) warnings.push(anomaly)
      }
      if (isNew) {
        return {
          entity:
            kind === 'char'
              ? normalizeCharacter(
                  id, betaList[id], betaEn, betaChs, 'beta', betaVersion, liveVersion
                )
              : normalizeWeaponOrArtifact(
                  id, kind, betaList[id], betaEn, betaChs, 'beta', betaVersion, liveVersion
                ),
        }
      }

      const detailDelta = classifyDetailDelta(
        entityKind,
        { en: liveEn, chs: liveChs },
        { en: betaEn, chs: betaChs }
      )
      const listDelta = classifyListDelta(liveList[id], betaList[id])
      const delta = strongestDelta(detailDelta, listDelta)
      if (!delta) return { unchanged: true }
      if (delta === 'hyperlink-only') {
        const item = betaList[id] as Record<string, unknown>
        const existing = liveList[id] as Record<string, unknown>
        return {
          metadata: {
          kind: entityKind,
          id,
          name: String(item.enName ?? betaEn?.info?.name ?? id),
          nameZh: String(item.chsName ?? betaChs?.info?.name ?? existing.chsName ?? '') || undefined,
          },
        }
      }

      const entity =
        kind === 'char'
          ? normalizeCharacter(
              id, betaList[id], betaEn, betaChs, 'beta-modified', betaVersion, liveVersion
            )
          : normalizeWeaponOrArtifact(
              id, kind, betaList[id], betaEn, betaChs, 'beta-modified', betaVersion, liveVersion
            )
      return { entity: { ...entity, deltaType: delta } }
    })

    for (const result of results) {
      if (result?.entity) entities.push(result.entity)
      else if (result?.metadata) hyperlinkOnlyChanges.push(result.metadata)
      else if (result?.unchanged) unchanged++
    }
  }

  const refinementWarnings = new Map<
    string,
    { entity: GameEntity; coefficients: GameEntity['coefficients'] }
  >()
  for (const e of entities) {
    errors.push(...validateEntity(e))
    for (const c of e.coefficients) {
      if (c.type !== 'unknown') continue
      const source = (c.textZh ?? c.textEn ?? '').match(/^\[([^\]]+)\]/)?.[1]
      if (source && /^passive\.R[1-5]$/.test(source)) {
        const normalize = (value: string | undefined) =>
          (value ?? '')
            .replace(/\[passive\.R[1-5]\]/g, '[passive.R#]')
            .replace(/\d[\d,]*(?:\.\d+)?%?/g, '#')
            .replace(/\s+/g, ' ')
            .trim()
        const key = [
          e.kind,
          e.id,
          c.matchedTemplate,
          c.alignment,
          normalize(c.textZh),
          normalize(c.textEn),
        ].join('|')
        const group = refinementWarnings.get(key) ?? { entity: e, coefficients: [] }
        group.coefficients.push(c)
        refinementWarnings.set(key, group)
        continue
      }
      const alignment = c.alignment ? `${c.alignment} ` : ''
      warnings.push(
        `${describeEntity(e)}: ${alignment}unclassified [${c.matchedTemplate}] ${formatCoefficientText(c)}`
      )
    }
    for (const issue of e.descriptionAlignmentIssues ?? []) {
      warnings.push(
        `${describeEntity(e)}: ${issue.language}-only [${issue.source}] "${issue.text}"`
      )
    }
  }

  for (const { entity, coefficients } of refinementWarnings.values()) {
    const byRank = new Map<number, (typeof coefficients)[number]>()
    for (const coefficient of coefficients) {
      const source = (coefficient.textZh ?? coefficient.textEn ?? '').match(/^\[passive\.R([1-5])\]/)
      if (source) byRank.set(Number(source[1]), coefficient)
    }
    const ranks = [...byRank.keys()].sort((a, b) => a - b)
    const representative = byRank.get(ranks[0])
    if (!representative) continue
    const replaceSource = (text: string | undefined) =>
      text?.replace(/^\[passive\.R\d\]/, `[passive.R${ranks[0]}-R${ranks[ranks.length - 1]}]`)
    const numberLists = ranks.map((rank) => {
      const value = byRank.get(rank)?.textZh ?? byRank.get(rank)?.textEn ?? ''
      return value
        .replace(/^\[passive\.R\d\]\s*/, '')
        .match(/\d[\d,]*(?:\.\d+)?%?/g) ?? []
    })
    const varying = numberLists[0]
      .map((_, index) => numberLists.map((values) => values[index]).filter(Boolean))
      .filter((values) => new Set(values).size > 1)
    const sequence = varying.length
      ? `; differing R values ${varying.map((values) => values.join('/')).join(', ')}`
      : ''
    warnings.push(
      `${describeEntity(entity)}: unclassified [${representative.matchedTemplate}] ` +
        [
          replaceSource(representative.textEn)
            ? `EN "${replaceSource(representative.textEn)}"`
            : undefined,
          replaceSource(representative.textZh)
            ? `CHS "${replaceSource(representative.textZh)}"`
            : undefined,
        ]
          .filter(Boolean)
          .join(' · ') +
        sequence
    )
  }

  const totalBetaEntities =
    Object.keys(await cachedJson(urls.list(betaVersion, 'char'))).length +
    Object.keys(await cachedJson(urls.list(betaVersion, 'weapon'))).length +
    Object.keys(await cachedJson(urls.list(betaVersion, 'artifact'))).length
  const report: SyncReport = {
    dataVersion: betaVersion,
    liveVersion,
    unreleased: true,
    fetchedAt: new Date().toISOString(),
    counts: {
      added: entities.filter((e) => e.status === 'beta').length,
      modified: entities.filter((e) => e.status === 'beta-modified').length,
      unchanged,
      hyperlinkOnly: hyperlinkOnlyChanges.length,
    },
    warnings,
    errors,
  }

  const classifications = {
    'params-modified': entities.filter((e) => e.deltaType === 'params-modified').length,
    'text-only': entities.filter((e) => e.deltaType === 'text-only').length,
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
    `- Entity delta: ${report.counts.added + report.counts.modified} (${report.counts.added} added + ${report.counts.modified} modified); unchanged in scope: ${report.counts.unchanged}; hyperlink-only metadata excluded from overlay: ${report.counts.hyperlinkOnly}`,
    `- Modified classification: params-modified=${classifications['params-modified']} · text-only=${classifications['text-only']}`,
    `- Detail diff coverage: compared EN+CHS detail payloads for ${comparedDetails} existing entities; raw payload changed for ${rawChangedDetails}; beta roster total ${totalBetaEntities}.`,
    ``,
    `## Entities`,
    ``,
    ...entities.map(
      (e) =>
        `- [${e.status}]${e.deltaType ? ` [${e.deltaType}]` : ''} ${e.kind} ${e.id} ${e.name} (${e.nameZh ?? ''}) — ${e.coefficients.length} coefficients`
    ),
    ``,
    `## Hyperlink-only metadata changes (not applied to the overlay)`,
    ``,
    ...(hyperlinkOnlyChanges.length
      ? hyperlinkOnlyChanges.map(
          (change) => `- ${change.kind} ${change.id} ${change.name} (${change.nameZh ?? ''})`
        )
      : ['- none']),
    ``,
    `## Warnings (${warnings.length}; unclassified / ZH-EN alignment — review before modeling)`,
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
      `unchanged=${unchanged} hyperlinkOnly=${report.counts.hyperlinkOnly} ` +
      `warnings=${warnings.length} errors=${errors.length}`
  )
  console.log('wrote data/beta-overlay.json and data/sync-report.md')

  if (withSnapshot) {
    const snapDir = join(root, 'data', 'snapshots')
    for (const version of [betaVersion, liveVersion]) {
      for (const locale of ['en', 'chs'] as const) {
        const snapshot = await fetchDatasetSnapshot(version, locale, cachedJson)
        await saveDatasetSnapshot(snapshot, snapDir)
      }
    }
    console.log(`wrote hashed char/weapon/artifact snapshots for ${betaVersion} and ${liveVersion}`)
  }

  if (withDomainReport) {
    const enSnap = await fetchRosterSnapshot(betaVersion, 'en', cachedJson)
    const chsSnap = await fetchRosterSnapshot(betaVersion, 'chs', cachedJson)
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

  if (errors.length) process.exitCode = 1
}

await main()
