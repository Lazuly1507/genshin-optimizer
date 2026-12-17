import type { EntityKind, SyncDeltaKind } from './types'

export type { SyncDeltaKind } from './types'
export type SyncLocalePayloads = Readonly<{
  en?: unknown
  chs?: unknown
}>

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, nested]) => [key, stableValue(nested)])
    )
  }
  return value
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(stableValue(value)) ?? 'undefined'
}

function withoutTextAndLinks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutTextAndLinks)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !/^(?:description|hyperlinks?|links?)$/i.test(key))
      .map(([key, nested]) => [key, withoutTextAndLinks(nested)])
  )
}

function characterMechanics(detail: any): unknown {
  const passives = Object.fromEntries(
    ['p1', 'p2', 'p3', 'p4']
      .filter((key) => detail?.passives?.[key] !== undefined)
      .map((key) => [key, detail.passives[key]])
  )
  const constellations = Object.fromEntries(
    ['const1', 'const2', 'const3', 'const4', 'const5', 'const6']
      .filter((key) => detail?.constellations?.[key] !== undefined)
      .map((key) => [key, detail.constellations[key]])
  )
  return withoutTextAndLinks({
    attributes: detail?.info?.attributes,
    skills: detail?.skills,
    passives,
    constellations,
  })
}

function mechanicsProjection(kind: EntityKind, detail: any): unknown {
  return kind === 'character'
    ? characterMechanics(detail)
    : withoutTextAndLinks(detail)
}

function stripDescriptionMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\{LINK#[^}]+\}/g, '')
    .replace(/\{\/LINK\}/g, '')
    .replace(/\\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim()
}

function numericSignature(text: string): number[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((value) =>
    Number(value.replace(/,/g, ''))
  )
}

function collectDescriptions(kind: EntityKind, detail: any): Map<string, string> {
  const descriptions = new Map<string, string>()
  const add = (path: string, value: unknown) => {
    if (typeof value === 'string') descriptions.set(path, value)
  }

  if (kind === 'character') {
    for (const [key, skill] of Object.entries(detail?.skills ?? {})) {
      add(`skills.${key}.description`, (skill as any)?.description)
    }
    for (const key of ['p1', 'p2', 'p3', 'p4']) {
      add(`passives.${key}.description`, detail?.passives?.[key]?.description)
    }
    for (const key of ['const1', 'const2', 'const3', 'const4', 'const5', 'const6']) {
      add(`constellations.${key}.description`, detail?.constellations?.[key]?.description)
    }
  } else if (kind === 'weapon') {
    for (const [rank, refinement] of Object.entries(
      detail?.passive?.refinements ?? {}
    )) {
      add(`passive.refinements.${rank}.description`, (refinement as any)?.description)
    }
  } else {
    for (const [piece, bonus] of Object.entries(detail?.info?.setBonuses ?? {})) {
      add(`info.setBonuses.${piece}.description`, (bonus as any)?.description)
    }
  }
  return descriptions
}

function collectLinkMetadata(value: unknown, path = ''): unknown[] {
  if (Array.isArray(value)) {
    return value.flatMap((nested, index) => collectLinkMetadata(nested, `${path}[${index}]`))
  }
  if (!value || typeof value !== 'object') return []
  return Object.entries(value as Record<string, unknown>).flatMap(([key, nested]) => {
    const nextPath = path ? `${path}.${key}` : key
    if (/^(?:hyperlinks?|links?)$/i.test(key)) return [[nextPath, nested]]
    return collectLinkMetadata(nested, nextPath)
  })
}

function visiblePayloadWithoutLinks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(visiblePayloadWithoutLinks)
  if (typeof value === 'string') return stripDescriptionMarkup(value)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !/^(?:hyperlinks?|links?)$/i.test(key))
      .map(([key, nested]) => [key, visiblePayloadWithoutLinks(nested)])
  )
}

/** Classifies changes to the mechanics-relevant EN/CHS detail payloads. */
export function classifyDetailDelta(
  kind: EntityKind,
  before: SyncLocalePayloads,
  after: SyncLocalePayloads
): SyncDeltaKind | undefined {
  let textChanged = false
  let linkChanged = false

  for (const locale of ['en', 'chs'] as const) {
    const beforeDetail = before[locale]
    const afterDetail = after[locale]
    if (stableStringify(mechanicsProjection(kind, beforeDetail)) !== stableStringify(mechanicsProjection(kind, afterDetail))) {
      return 'params-modified'
    }

    const beforeDescriptions = collectDescriptions(kind, beforeDetail)
    const afterDescriptions = collectDescriptions(kind, afterDetail)
    for (const path of new Set([...beforeDescriptions.keys(), ...afterDescriptions.keys()])) {
      const oldText = beforeDescriptions.get(path) ?? ''
      const newText = afterDescriptions.get(path) ?? ''
      if (oldText === newText) continue
      const oldVisibleText = stripDescriptionMarkup(oldText)
      const newVisibleText = stripDescriptionMarkup(newText)
      if (numericSignature(oldVisibleText).join(',') !== numericSignature(newVisibleText).join(',')) {
        return 'params-modified'
      }
      if (oldVisibleText !== newVisibleText) textChanged = true
      else linkChanged = true
    }

    if (
      stableStringify(collectLinkMetadata(beforeDetail)) !==
      stableStringify(collectLinkMetadata(afterDetail))
    ) {
      linkChanged = true
    }
  }

  if (textChanged) return 'text-only'
  if (linkChanged) {
    const beforeVisible = ['en', 'chs'].map((locale) =>
      visiblePayloadWithoutLinks(before[locale as 'en' | 'chs'])
    )
    const afterVisible = ['en', 'chs'].map((locale) =>
      visiblePayloadWithoutLinks(after[locale as 'en' | 'chs'])
    )
    if (stableStringify(beforeVisible) === stableStringify(afterVisible)) {
      return 'hyperlink-only'
    }
  }
  return undefined
}

export function classifyListDelta(
  before: unknown,
  after: unknown
): SyncDeltaKind | undefined {
  if (stableStringify(before) === stableStringify(after)) return undefined
  if (stableStringify(withoutTextAndLinks(before)) === stableStringify(withoutTextAndLinks(after))) {
    return 'hyperlink-only'
  }
  const beforeText = stableStringify(before)
  const afterText = stableStringify(after)
  if (numericSignature(beforeText).join(',') !== numericSignature(afterText).join(',')) {
    return 'params-modified'
  }
  return 'text-only'
}

/** Full payload equality is retained separately from the modeling projection. */
export function payloadsEqual(before: unknown, after: unknown): boolean {
  return stableStringify(before) === stableStringify(after)
}
