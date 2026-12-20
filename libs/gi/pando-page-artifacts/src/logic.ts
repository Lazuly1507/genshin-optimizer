import {
  allArtifactSlotKeys,
  allSubstatKeys,
} from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact } from '@genshin-optimizer/gi/db'
import { getArtifactEfficiency } from '@genshin-optimizer/gi/util'

export const pandoArtifactSortKeys = [
  'rarity',
  'level',
  'set',
  'slot',
  'efficiency',
  'mefficiency',
] as const
export type PandoArtifactSortKey = (typeof pandoArtifactSortKeys)[number]

const allSubs = new Set(allSubstatKeys)
const slotIndex = (a: ICachedArtifact) => allArtifactSlotKeys.indexOf(a.slotKey)

/** Stable light sort; efficiency is computed once per artifact. */
export function sortArtifacts(
  arts: ICachedArtifact[],
  key: PandoArtifactSortKey,
  ascending: boolean
): ICachedArtifact[] {
  const eff = new Map<string, { c: number; m: number }>()
  if (key === 'efficiency' || key === 'mefficiency')
    for (const a of arts) {
      const e = getArtifactEfficiency(a, allSubs)
      eff.set(a.id, { c: e.currentEfficiency, m: e.maxEfficiency })
    }
  const cmp = (a: ICachedArtifact, b: ICachedArtifact) => {
    switch (key) {
      case 'level':
        return a.level - b.level || a.rarity - b.rarity
      case 'set':
        return a.setKey.localeCompare(b.setKey) || slotIndex(a) - slotIndex(b)
      case 'slot':
        return slotIndex(a) - slotIndex(b) || b.rarity - a.rarity
      case 'efficiency':
        return (eff.get(a.id)?.c ?? 0) - (eff.get(b.id)?.c ?? 0)
      case 'mefficiency':
        return (eff.get(a.id)?.m ?? 0) - (eff.get(b.id)?.m ?? 0)
      default:
        return a.rarity - b.rarity || a.level - b.level
    }
  }
  return [...arts].sort((a, b) => (ascending ? cmp(a, b) : -cmp(a, b)))
}

/**
 * Editor draft validation (M3b slim editor): structural rules the db
 * would silently clamp/drop are checked up front, then the real
 * `validateArtifact` (Zod GOOD schema + db rules) has the last word.
 */
export { validateArtifactDraft as validateDraft } from '@genshin-optimizer/gi/db'
