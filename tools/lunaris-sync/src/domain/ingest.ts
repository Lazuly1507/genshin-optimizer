import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSourceEvidence, type SourceEvidence, type SourceLocale } from './evidence'
import { abilityId, entityId, formulaId, hitId, type EntityId } from './identity'
import type {
  Ability,
  AbilityKind,
  EffectDefinition,
  HitDefinition,
  StateDefinition,
  SubFaction,
} from './kit'
import type { LunarisDataKind, RawEntitySnapshot } from '../types'

export interface ParsedKitFile {
  readonly characterKey: string
  readonly version?: string
  readonly subFaction?: SubFaction
  readonly sourceDescriptions?: {
    readonly en?: string
    readonly zh?: string
  }
  readonly states?: readonly StateDefinition[]
  readonly effects: readonly EffectDefinition[]
}

export interface NormalizeKitOptions {
  readonly parsedKit?: ParsedKitFile
  readonly parsedKitsDir?: string
}

export const DEFAULT_PARSED_KITS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'data',
  'parsed-kits'
)

export interface RawRosterSnapshot {
  readonly version: string
  readonly locale: SourceLocale
  readonly fetchedAt: string
  readonly charList: Readonly<Record<string, unknown>>
  readonly characters: Readonly<Record<string, unknown>>
}

export interface CharacterKitDraft {
  readonly id: EntityId
  readonly version: string
  readonly localeNames: Readonly<Record<string, string>>
  readonly baseStats: Readonly<Record<string, number>>
  readonly subFaction?: SubFaction
  readonly abilities: readonly Ability[]
  readonly states: readonly StateDefinition[]
  readonly effects: readonly EffectDefinition[]
  readonly unresolvedDescriptions: readonly SourceEvidence[]
  readonly warnings: readonly string[]
}

export interface RosterCompletenessReport {
  readonly totalCharacters: number
  readonly totalAbilities: number
  readonly totalHits: number
  readonly totalUnresolvedDescriptions: number
  readonly warnings: readonly string[]
}

/** Persists immutable raw payloads under <baseDir>/<version>/<locale>/... */
export async function saveRosterSnapshot(
  snapshot: RawRosterSnapshot,
  baseDir: string
): Promise<void> {
  const rootDir = join(baseDir, snapshot.version, snapshot.locale)
  const charDir = join(rootDir, 'char')
  await mkdir(charDir, { recursive: true })
  await writeFile(
    join(rootDir, 'manifest.json'),
    JSON.stringify(
      {
        version: snapshot.version,
        locale: snapshot.locale,
        fetchedAt: snapshot.fetchedAt,
        characterIds: Object.keys(snapshot.characters),
      },
      null,
      2
    )
  )
  await writeFile(
    join(rootDir, 'charlist.json'),
    JSON.stringify(snapshot.charList, null, 2)
  )
  for (const [id, payload] of Object.entries(snapshot.characters)) {
    await writeFile(
      join(charDir, `${id}.json`),
      JSON.stringify(payload, null, 2)
    )
  }
}

/** Persists every Lunaris entity list/detail and a SHA-256 per raw JSON file. */
export async function saveDatasetSnapshot(
  snapshot: RawEntitySnapshot,
  baseDir: string
): Promise<void> {
  const rootDir = join(baseDir, snapshot.version, snapshot.locale)
  const hashes: Record<string, string> = {}
  const detailIds = {} as Record<LunarisDataKind, string[]>
  await mkdir(rootDir, { recursive: true })

  const savePayload = async (relativePath: string, payload: unknown) => {
    const serialized = JSON.stringify(payload, null, 2)
    await mkdir(dirname(join(rootDir, relativePath)), { recursive: true })
    await writeFile(join(rootDir, relativePath), serialized)
    hashes[relativePath.replace(/\\/g, '/')] = createHash('sha256')
      .update(serialized)
      .digest('hex')
  }

  for (const kind of ['char', 'weapon', 'artifact'] as const) {
    await savePayload(`${kind}list.json`, snapshot.lists[kind])
    detailIds[kind] = Object.keys(snapshot.details[kind]).sort()
    for (const [id, payload] of Object.entries(snapshot.details[kind])) {
      await savePayload(`${kind}/${id}.json`, payload)
    }
  }

  await writeFile(
    join(rootDir, 'manifest.json'),
    JSON.stringify(
      {
        version: snapshot.version,
        locale: snapshot.locale,
        fetchedAt: snapshot.fetchedAt,
        entityIds: Object.fromEntries(
          (['char', 'weapon', 'artifact'] as const).map((kind) => [
            kind,
            Object.keys(snapshot.lists[kind]).sort(),
          ])
        ),
        detailIds,
        hashes,
      },
      null,
      2
    )
  )
}

/** Loads a complete locale snapshot and verifies every stored content hash. */
export async function loadDatasetSnapshot(
  version: string,
  locale: SourceLocale,
  baseDir: string
): Promise<RawEntitySnapshot> {
  const rootDir = join(baseDir, version, locale)
  const manifest = JSON.parse(await readFile(join(rootDir, 'manifest.json'), 'utf8')) as {
    fetchedAt: string
    detailIds: Record<LunarisDataKind, string[]>
    hashes: Record<string, string>
  }
  const readPayload = async (relativePath: string): Promise<unknown> => {
    const serialized = await readFile(join(rootDir, relativePath), 'utf8')
    const actualHash = createHash('sha256').update(serialized).digest('hex')
    if (manifest.hashes[relativePath] !== actualHash) {
      throw new Error(`Snapshot hash mismatch for ${version}/${locale}/${relativePath}`)
    }
    return JSON.parse(serialized)
  }

  const lists = {} as RawEntitySnapshot['lists']
  const details = {} as RawEntitySnapshot['details']
  for (const kind of ['char', 'weapon', 'artifact'] as const) {
    lists[kind] = (await readPayload(`${kind}list.json`)) as Record<string, unknown>
    details[kind] = {}
    for (const id of manifest.detailIds[kind]) {
      details[kind][id] = await readPayload(`${kind}/${id}.json`)
    }
  }
  return { version, locale, fetchedAt: manifest.fetchedAt, lists, details }
}

/** Loads a previously saved raw roster snapshot from disk. */
export async function loadRosterSnapshot(
  version: string,
  locale: SourceLocale,
  baseDir: string
): Promise<RawRosterSnapshot> {
  const rootDir = join(baseDir, version, locale)
  const manifest = JSON.parse(
    await readFile(join(rootDir, 'manifest.json'), 'utf8')
  ) as { fetchedAt: string }
  const charList = JSON.parse(
    await readFile(join(rootDir, 'charlist.json'), 'utf8')
  ) as Record<string, unknown>

  const charDir = join(rootDir, 'char')
  const files = await readdir(charDir)
  const characters: Record<string, unknown> = {}
  for (const file of files) {
    if (!file.endsWith('.json')) continue
    const id = file.slice(0, -'.json'.length)
    characters[id] = JSON.parse(await readFile(join(charDir, file), 'utf8'))
  }

  return {
    version,
    locale,
    fetchedAt: manifest.fetchedAt,
    charList,
    characters,
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined
}

function extractBaseStats(raw: Record<string, unknown> | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  const stats = asRecord(raw?.baseStats)
  if (!stats) return out
  for (const [k, v] of Object.entries(stats)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v
    }
  }
  return out
}

function skillKindOf(key: string): AbilityKind {
  if (key.includes('normal')) return 'normal'
  if (key.includes('skill')) return 'skill'
  if (key.includes('burst')) return 'burst'
  return 'skill'
}

function resolveParsedKit(
  charId: string,
  enName: string | undefined,
  options: NormalizeKitOptions = {}
): ParsedKitFile | undefined {
  if (options.parsedKit) return options.parsedKit
  const dir = options.parsedKitsDir ?? DEFAULT_PARSED_KITS_DIR
  const candidates = [charId, enName].filter(
    (c): c is string => typeof c === 'string' && c.trim().length > 0
  )
  for (const candidate of candidates) {
    const clean = candidate.replace(/\s+/g, '')
    for (const fileName of [`${candidate}.json`, `${clean}.json`]) {
      const fullPath = join(dir, fileName)
      if (existsSync(fullPath)) {
        return JSON.parse(readFileSync(fullPath, 'utf8')) as ParsedKitFile
      }
    }
  }
  return undefined
}

/**
 * Normalizes a character's EN/CHS raw payloads by stable upstream path.
 * When a static parsed kit JSON exists under `data/parsed-kits/`, loads its
 * `EffectDefinition[]` and `StateDefinition[]` directly instead of leaving
 * descriptions unresolved.
 */
export function normalizeKit(
  charId: string,
  enSnapshot: RawRosterSnapshot,
  chsSnapshot?: RawRosterSnapshot,
  options: NormalizeKitOptions = {}
): CharacterKitDraft {
  if (chsSnapshot && chsSnapshot.version !== enSnapshot.version) {
    throw new Error(
      `Version mismatch for ${charId}: en=${enSnapshot.version} vs chs=${chsSnapshot.version}`
    )
  }

  const version = enSnapshot.version
  const enRaw = asRecord(enSnapshot.characters[charId])
  const chsRaw = chsSnapshot ? asRecord(chsSnapshot.characters[charId]) : undefined

  const enEmbeddedVersion = asString(enRaw?.version)
  if (enEmbeddedVersion && enEmbeddedVersion !== version) {
    throw new Error(
      `Version mismatch in EN payload for ${charId}: expected ${version}, got ${enEmbeddedVersion}`
    )
  }
  const chsEmbeddedVersion = asString(chsRaw?.version)
  if (chsEmbeddedVersion && chsEmbeddedVersion !== version) {
    throw new Error(
      `Version mismatch in CHS payload for ${charId}: expected ${version}, got ${chsEmbeddedVersion}`
    )
  }

  const warnings: string[] = []
  if (!enRaw) {
    warnings.push(`Missing en payload for character ${charId} at version ${version}`)
  }
  if (!chsRaw) {
    warnings.push(`Missing chs payload for character ${charId} at version ${version}`)
  }

  const localeNames: Record<string, string> = {}
  const enName = asString(enRaw?.name) ?? asString(asRecord(enSnapshot.charList[charId])?.name)
  const chsName =
    asString(chsRaw?.name) ??
    (chsSnapshot ? asString(asRecord(chsSnapshot.charList[charId])?.name) : undefined)
  if (enName) localeNames.en = enName
  if (chsName) localeNames.chs = chsName

  const abilities: Ability[] = []
  const unresolvedDescriptions: SourceEvidence[] = []

  const parsedKit = resolveParsedKit(charId, enName, options)
  const collectDescription = (
    locale: SourceLocale,
    path: string,
    rawText: string | undefined
  ) => {
    if (!rawText || parsedKit) return
    unresolvedDescriptions.push(
      createSourceEvidence({
        sourceEntity: charId,
        version,
        locale,
        path,
        rawText,
        extractionMethod: 'raw-snapshot',
        classification: 'unresolved',
        confidence: 'low',
        reviewStatus: 'pending',
      })
    )
  }

  const enSkills = asRecord(enRaw?.skills) ?? {}
  const chsSkills = asRecord(chsRaw?.skills) ?? {}
  const skillKeys = new Set([...Object.keys(enSkills), ...Object.keys(chsSkills)])

  for (const key of skillKeys) {
    const enSkill = asRecord(enSkills[key])
    const chsSkill = asRecord(chsSkills[key])
    const abLocaleNames: Record<string, string> = {}
    if (asString(enSkill?.name)) abLocaleNames.en = asString(enSkill?.name)!
    if (asString(chsSkill?.name)) abLocaleNames.chs = asString(chsSkill?.name)!

    const abEvidence: SourceEvidence[] = []
    if (asString(enSkill?.description)) {
      const ev = createSourceEvidence({
        sourceEntity: charId,
        version,
        locale: 'en',
        path: `skills.${key}.description`,
        rawText: asString(enSkill?.description)!,
        extractionMethod: 'raw-snapshot',
        classification: 'descriptive-only',
        confidence: 'medium',
        reviewStatus: 'pending',
      })
      abEvidence.push(ev)
      collectDescription('en', `skills.${key}.description`, asString(enSkill?.description))
    }
    if (asString(chsSkill?.description)) {
      const ev = createSourceEvidence({
        sourceEntity: charId,
        version,
        locale: 'chs',
        path: `skills.${key}.description`,
        rawText: asString(chsSkill?.description)!,
        extractionMethod: 'raw-snapshot',
        classification: 'descriptive-only',
        confidence: 'medium',
        reviewStatus: 'pending',
      })
      abEvidence.push(ev)
      collectDescription('chs', `skills.${key}.description`, asString(chsSkill?.description))
    }

    const hits: HitDefinition[] = []
    const enMultipliers = asRecord(enSkill?.multipliers) ?? {}
    for (const [hitKey, hitVal] of Object.entries(enMultipliers)) {
      const path = `skills.${key}.multipliers.${hitKey}`
      hits.push({
        id: hitId(charId, `${key}.${hitKey}`),
        damageType: 'none',
        hitRole: skillKindOf(key) === 'normal' ? 'normal' : 'skill',
        talentRef: path,
        formulaId: formulaId(charId, `${key}.${hitKey}`),
        evidence: [
          createSourceEvidence({
            sourceEntity: charId,
            version,
            locale: 'en',
            path,
            rawText: JSON.stringify(hitVal),
            extractionMethod: 'path-table',
            classification: 'verified-mechanic',
            confidence: 'high',
            reviewStatus: 'pending',
          }),
        ],
      })
    }

    abilities.push({
      id: abilityId(charId, key),
      kind: skillKindOf(key),
      talentLevel: 10,
      localeNames: abLocaleNames,
      hits,
      evidence: abEvidence,
    })
  }

  const enPassives = Array.isArray(enRaw?.passives) ? enRaw.passives : []
  enPassives.forEach((p, idx) => {
    collectDescription('en', `passives.${idx}.description`, asString(asRecord(p)?.description))
  })
  const chsPassives = Array.isArray(chsRaw?.passives) ? chsRaw.passives : []
  chsPassives.forEach((p, idx) => {
    collectDescription('chs', `passives.${idx}.description`, asString(asRecord(p)?.description))
  })

  const enConsts = asRecord(enRaw?.constellations) ?? {}
  for (const [cKey, cVal] of Object.entries(enConsts)) {
    collectDescription(
      'en',
      `constellations.${cKey}.description`,
      asString(asRecord(cVal)?.description)
    )
  }
  const chsConsts = asRecord(chsRaw?.constellations) ?? {}
  for (const [cKey, cVal] of Object.entries(chsConsts)) {
    collectDescription(
      'chs',
      `constellations.${cKey}.description`,
      asString(asRecord(cVal)?.description)
    )
  }

  return {
    id: entityId('character', charId),
    version,
    localeNames,
    baseStats: extractBaseStats(enRaw ?? chsRaw),
    subFaction: parsedKit?.subFaction,
    abilities,
    states: parsedKit?.states ?? [],
    effects: parsedKit?.effects ?? [],
    unresolvedDescriptions,
    warnings,
  }
}

export function buildRosterReport(
  drafts: readonly CharacterKitDraft[]
): RosterCompletenessReport {
  let totalAbilities = 0
  let totalHits = 0
  let totalUnresolvedDescriptions = 0
  const warnings: string[] = []

  for (const draft of drafts) {
    totalAbilities += draft.abilities.length
    for (const ab of draft.abilities) {
      totalHits += ab.hits.length
    }
    totalUnresolvedDescriptions += draft.unresolvedDescriptions.length
    warnings.push(...draft.warnings)
  }

  return {
    totalCharacters: drafts.length,
    totalAbilities,
    totalHits,
    totalUnresolvedDescriptions,
    warnings,
  }
}
