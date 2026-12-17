import type { LunarisDataKind, RawEntitySnapshot, SourceLocale } from './types'

/**
 * Lunaris data layout (verified against the live site bundle, 2026-12-15):
 *
 *   GET https://api.lunaris.moe/data/version.json
 *     -> { version: "7.3.50", upcoming: "7.4", versions: [...] }
 *   GET https://api.lunaris.moe/data/{version}/charlist.json
 *   GET https://api.lunaris.moe/data/{version}/weaponlist.json
 *   GET https://api.lunaris.moe/data/{version}/artifactlist.json
 *   GET https://api.lunaris.moe/data/{version}/{en|chs}/char/{id}.json
 *   GET https://api.lunaris.moe/data/{version}/{en|chs}/weapon/{id}.json
 *   GET https://api.lunaris.moe/data/{version}/{en|chs}/artifact/{id}.json
 *
 * "Show Unreleased" on the site switches the dataset from the latest live
 * release (e.g. 7.3.0) to the newest beta build (e.g. 7.3.50, upcoming
 * 7.4). The sync therefore diffs beta version vs live version: entities
 * only in beta are new, entities whose detail payload changed are
 * beta-modified existing entities.
 */

export const LUNARIS_API_BASE =
  process.env.LUNARIS_API_BASE ?? 'https://api.lunaris.moe/data/'

export interface VersionInfo {
  version: string
  upcoming?: string
  versions: string[]
}

/** Latest live release = newest `x.y.0` in the version list. */
export function liveVersionOf(info: VersionInfo): string {
  const live = info.versions.find((v) => /^\d+\.\d+\.0$/.test(v))
  if (!live) throw new Error(`No live x.y.0 version in ${info.versions.join(', ')}`)
  return live
}

export const urls = {
  version: () => `${LUNARIS_API_BASE}version.json`,
  list: (version: string, kind: 'char' | 'weapon' | 'artifact') =>
    `${LUNARIS_API_BASE}${version}/${kind}list.json`,
  detail: (
    version: string,
    lang: 'en' | 'chs',
    kind: 'char' | 'weapon' | 'artifact',
    id: string
  ) => `${LUNARIS_API_BASE}${version}/${lang}/${kind}/${id}.json`,
}

const dataKinds: readonly LunarisDataKind[] = ['char', 'weapon', 'artifact']

export async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: {
      'user-agent':
        'genshin-optimizer-easy/lunaris-sync (personal beta-data overlay; cached, low-rate)',
      accept: 'application/json',
    },
  })
  if (res.status === 403 || res.status === 429) {
    throw new Error(
      `Lunaris returned ${res.status} for ${url}. Stopping sync; do not retry in a loop.`
    )
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.json()
}

/** Fetches lists and both-level detail payloads for a complete locale snapshot. */
export async function fetchDatasetSnapshot(
  version: string,
  locale: SourceLocale,
  fetcher: (url: string) => Promise<unknown> = fetchJson
): Promise<RawEntitySnapshot> {
  const lists = {} as RawEntitySnapshot['lists']
  const details = {} as RawEntitySnapshot['details']

  for (const kind of dataKinds) {
    const rawList = await fetcher(urls.list(version, kind))
    if (!rawList || typeof rawList !== 'object' || Array.isArray(rawList)) {
      throw new Error(`Invalid ${kind} list for Lunaris version ${version}`)
    }
    const list = rawList as Record<string, unknown>
    lists[kind] = list
    details[kind] = {}

    const ids = Object.keys(list)
    for (let offset = 0; offset < ids.length; offset += 4) {
      const batch = ids.slice(offset, offset + 4)
      const results = await Promise.all(
        batch.map(async (id) => {
          try {
            return [id, await fetcher(urls.detail(version, locale, kind, id))] as const
          } catch (err) {
            if (err instanceof Error && err.message.startsWith('HTTP 404')) {
              return [id, undefined] as const
            }
            throw err
          }
        })
      )
      for (const [id, payload] of results) {
        if (payload !== undefined && payload !== null) details[kind][id] = payload
      }
    }
  }

  return { version, locale, fetchedAt: new Date().toISOString(), lists, details }
}

export async function fetchRosterSnapshot(
  version: string,
  locale: 'en' | 'chs',
  fetcher: (url: string) => Promise<unknown> = fetchJson
): Promise<{
  version: string
  locale: 'en' | 'chs'
  fetchedAt: string
  charList: Record<string, unknown>
  characters: Record<string, unknown>
}> {
  const rawCharList = await fetcher(urls.list(version, 'char'))
  if (
    rawCharList === null ||
    typeof rawCharList !== 'object' ||
    Array.isArray(rawCharList)
  ) {
    throw new Error(`Invalid character list for Lunaris version ${version}`)
  }
  const charList = rawCharList as Record<string, unknown>
  const characters: Record<string, unknown> = {}
  const ids = Object.keys(charList)
  // Match the sync pipeline's existing four-request bound; don't flood the source.
  for (let offset = 0; offset < ids.length; offset += 4) {
    const batch = ids.slice(offset, offset + 4)
    const results = await Promise.all(
      batch.map(async (id) => {
        try {
          return [id, await fetcher(urls.detail(version, locale, 'char', id))] as const
        } catch (err) {
          if (err instanceof Error && err.message.startsWith('HTTP 404')) {
            return [id, undefined] as const
          }
          throw err
        }
      })
    )
    for (const [id, payload] of results) {
      if (payload !== undefined && payload !== null) characters[id] = payload
    }
  }
  return {
    version,
    locale,
    fetchedAt: new Date().toISOString(),
    charList,
    characters,
  }
}
